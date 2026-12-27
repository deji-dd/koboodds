import { writeFileSync } from "node:fs";

import {
	bootstrapMeanConfidenceInterval,
	DEFAULT_PAPER_BANKROLL_UNITS,
	fitPoissonModel,
	impliedProbabilityClv,
	logClv,
	meanImpliedProbabilityClv,
	meanLogClv,
	noVigProbabilities,
	type OneX2Outcome,
	paperProfitUnits,
	poissonOutcomeProbabilities,
	selectMaximumEdgePick,
} from "@koboodds/core";
import { and, asc, eq, inArray } from "drizzle-orm";

import { loadConfig } from "../src/config";
import { createDatabase } from "../src/db/client";
import { events, oddsSnapshots, results } from "../src/db/schema";
import {
	HISTORICAL_SEASONS,
	londonDateFromUtcMs,
	type MatchOutcome,
} from "../src/odds/football-data";

const SOURCE = "football-data.co.uk";
const BOOKMAKER = "betvictor";
const SEASONS = HISTORICAL_SEASONS.map((season) => season.label);
const EVALUATION_SEASONS = ["2022/23", "2023/24"] as const;
const BOOTSTRAP_SEED = 20261218;
const BOOTSTRAP_RESAMPLES = 10_000;
const ELO_START = 1500;
const ELO_HOME_ADVANTAGE = 65;
const ELO_K = 20;
const OUTPUT_PATH = "research/data/phase2-screen-result.json";

type Odds = readonly [number, number, number];

interface ScreenMatch {
	eventId: string;
	sourceEventId: string;
	season: string;
	date: string;
	kickoffAt: number;
	homeTeam: string;
	awayTeam: string;
	homeGoals: number;
	awayGoals: number;
	outcome: MatchOutcome;
	pre: Odds;
	closing: Odds;
}

interface PickRecord {
	eventId: string;
	season: string;
	selection: OneX2Outcome;
	edge: number | null;
	oddsTaken: number;
	oddsClose: number;
	won: boolean;
}

interface PickSummary {
	pickCount: number;
	totalProfitUnits: number;
	roi: number | null;
	finalBankrollUnits: number;
	meanLogClv: number | null;
	meanImpliedProbabilityDifference: number | null;
	halfRois: Record<string, number | null>;
}

function outcomeIndex(outcome: OneX2Outcome): 0 | 1 | 2 {
	return outcome === "home" ? 0 : outcome === "draw" ? 1 : 2;
}

function assertOutcome(value: string): MatchOutcome {
	if (value === "home" || value === "draw" || value === "away") {
		return value;
	}
	throw new Error(`Unexpected result outcome: ${value}`);
}

function oddsValues(
	rows: readonly (number | undefined)[],
	label: string,
	eventId: string,
): Odds {
	if (
		rows.length !== 3 ||
		rows.some(
			(value) => value === undefined || !Number.isFinite(value) || value <= 1,
		)
	) {
		throw new Error(`Incomplete ${label} odds for event ${eventId}`);
	}
	return [rows[0]!, rows[1]!, rows[2]!];
}

function winProbability(probabilities: readonly number[]): {
	home: number;
	draw: number;
	away: number;
} {
	return {
		home: probabilities[0]!,
		draw: probabilities[1]!,
		away: probabilities[2]!,
	};
}

function summarizePicks(
	picks: readonly PickRecord[],
	taxRate: number,
): PickSummary {
	const profits = picks.map((pick) => {
		const value = paperProfitUnits({
			stakeUnits: 1,
			decimalOdds: pick.oddsTaken,
			won: pick.won,
			withholdingTaxRate: taxRate,
		});
		if (value === null) {
			throw new Error("Could not settle a screen pick");
		}
		return value;
	});
	const totalProfitUnits = profits.reduce((sum, value) => sum + value, 0);
	const seasons = [...new Set(picks.map((pick) => pick.season))].sort();
	const halfRois: Record<string, number | null> = {};
	for (const season of seasons) {
		const seasonPicks = picks.filter((pick) => pick.season === season);
		const seasonProfit = seasonPicks.reduce(
			(sum, pick) =>
				sum +
				(paperProfitUnits({
					stakeUnits: 1,
					decimalOdds: pick.oddsTaken,
					won: pick.won,
					withholdingTaxRate: taxRate,
				}) ?? 0),
			0,
		);
		halfRois[season] =
			seasonPicks.length === 0 ? null : seasonProfit / seasonPicks.length;
	}

	return {
		pickCount: picks.length,
		totalProfitUnits,
		roi: picks.length === 0 ? null : totalProfitUnits / picks.length,
		finalBankrollUnits: DEFAULT_PAPER_BANKROLL_UNITS + totalProfitUnits,
		meanLogClv: meanLogClv(
			picks.map((pick) => ({
				oddsTaken: pick.oddsTaken,
				oddsClose: pick.oddsClose,
			})),
		),
		meanImpliedProbabilityDifference: meanImpliedProbabilityClv(
			picks.map((pick) => ({
				oddsTaken: pick.oddsTaken,
				oddsClose: pick.oddsClose,
			})),
		),
		halfRois,
	};
}

function addPick(
	picks: PickRecord[],
	match: ScreenMatch,
	selection: OneX2Outcome,
	edge: number | null,
): void {
	picks.push({
		eventId: match.eventId,
		season: match.season,
		selection,
		edge,
		oddsTaken: match.pre[outcomeIndex(selection)],
		oddsClose: match.closing[outcomeIndex(selection)],
		won: match.outcome === selection,
	});
}

function probabilityMetrics(matches: readonly ScreenMatch[]): {
	logLoss: number;
	brier: number;
} {
	let logLoss = 0;
	let brier = 0;
	for (const match of matches) {
		const fair = noVigProbabilities(match.pre);
		if (fair === null) {
			throw new Error(`Invalid pre-closing odds for ${match.eventId}`);
		}
		const actual = outcomeIndex(match.outcome);
		logLoss -= Math.log(fair[actual]!);
		for (let index = 0; index < fair.length; index += 1) {
			brier += (fair[index]! - (index === actual ? 1 : 0)) ** 2;
		}
	}
	return { logLoss: logLoss / matches.length, brier: brier / matches.length };
}

function favourite(match: ScreenMatch): OneX2Outcome {
	let bestIndex = 0;
	for (let index = 1; index < 3; index += 1) {
		if (match.pre[index]! < match.pre[bestIndex]!) {
			bestIndex = index;
		}
	}
	return (["home", "draw", "away"] as const)[bestIndex]!;
}

async function main(): Promise<void> {
	const config = loadConfig();
	const { client, db } = createDatabase(config.databaseUrl);

	try {
		const matchRows = await db
			.select({
				eventId: events.id,
				sourceEventId: events.sourceEventId,
				season: events.season,
				kickoffAt: events.kickoffAt,
				homeTeam: events.homeTeam,
				awayTeam: events.awayTeam,
				homeGoals: results.homeGoals,
				awayGoals: results.awayGoals,
				outcome: results.outcome,
			})
			.from(events)
			.innerJoin(results, eq(results.eventId, events.id))
			.where(
				and(eq(events.source, SOURCE), inArray(events.season, [...SEASONS])),
			)
			.orderBy(asc(events.kickoffAt), asc(events.sourceEventId));

		if (matchRows.length !== 1_900) {
			throw new Error(
				`Expected 1,900 historical matches, found ${matchRows.length}`,
			);
		}

		const oddsRows = await db
			.select({
				eventId: oddsSnapshots.eventId,
				selection: oddsSnapshots.selection,
				decimalOdds: oddsSnapshots.decimalOdds,
				isClosing: oddsSnapshots.isClosing,
			})
			.from(oddsSnapshots)
			.where(
				and(
					eq(oddsSnapshots.source, SOURCE),
					eq(oddsSnapshots.bookmaker, BOOKMAKER),
					eq(oddsSnapshots.market, "1X2"),
				),
			);
		const oddsByEvent = new Map<
			string,
			{ pre: (number | undefined)[]; closing: (number | undefined)[] }
		>();
		for (const row of oddsRows) {
			const target = oddsByEvent.get(row.eventId) ?? {
				pre: [undefined, undefined, undefined],
				closing: [undefined, undefined, undefined],
			};
			const selectionIndex =
				row.selection === "home" ? 0 : row.selection === "draw" ? 1 : 2;
			if (row.isClosing) {
				target.closing[selectionIndex] = row.decimalOdds;
			} else {
				target.pre[selectionIndex] = row.decimalOdds;
			}
			oddsByEvent.set(row.eventId, target);
		}

		const matches: ScreenMatch[] = matchRows.map((row) => {
			const odds = oddsByEvent.get(row.eventId);
			if (odds === undefined) {
				throw new Error(`Missing odds for event ${row.eventId}`);
			}
			return {
				eventId: row.eventId,
				sourceEventId: row.sourceEventId,
				season: row.season,
				date: londonDateFromUtcMs(row.kickoffAt),
				kickoffAt: row.kickoffAt,
				homeTeam: row.homeTeam,
				awayTeam: row.awayTeam,
				homeGoals: row.homeGoals,
				awayGoals: row.awayGoals,
				outcome: assertOutcome(row.outcome),
				pre: oddsValues(odds.pre, "pre-closing", row.eventId),
				closing: oddsValues(odds.closing, "closing", row.eventId),
			};
		});
		const evaluationMatches = matches.filter((match) =>
			(EVALUATION_SEASONS as readonly string[]).includes(match.season),
		);
		if (evaluationMatches.length !== 760) {
			throw new Error(
				`Expected 760 evaluation matches, found ${evaluationMatches.length}`,
			);
		}

		const matchesByDate = new Map<string, ScreenMatch[]>();
		for (const match of matches) {
			const day = matchesByDate.get(match.date) ?? [];
			day.push(match);
			matchesByDate.set(match.date, day);
		}
		const dates = [...matchesByDate.keys()].sort();

		const primaryPicks: PickRecord[] = [];
		const eloPicks: PickRecord[] = [];
		let fitCount = 0;
		const ratings = new Map<string, number>();
		for (const date of dates) {
			const day = matchesByDate.get(date) ?? [];
			const evaluationDay = day.filter((match) =>
				(EVALUATION_SEASONS as readonly string[]).includes(match.season),
			);

			if (evaluationDay.length > 0) {
				const training = matches
					.filter((match) => match.date < date)
					.map((match) => ({
						homeTeam: match.homeTeam,
						awayTeam: match.awayTeam,
						homeGoals: match.homeGoals,
						awayGoals: match.awayGoals,
					}));
				const model = fitPoissonModel(training);
				fitCount += 1;
				for (const match of evaluationDay) {
					const modelProbabilities = poissonOutcomeProbabilities(
						model,
						match.homeTeam,
						match.awayTeam,
					);
					const fair = noVigProbabilities(match.pre);
					if (fair === null) {
						throw new Error(`Invalid no-vig market for ${match.eventId}`);
					}
					const pick = selectMaximumEdgePick(
						modelProbabilities,
						winProbability(fair),
					);
					if (pick !== null) {
						addPick(primaryPicks, match, pick.selection, pick.edge);
					}
				}
			}

			const eloDeltas = new Map<string, number>();
			for (const match of day) {
				const homeRating = ratings.get(match.homeTeam) ?? ELO_START;
				const awayRating = ratings.get(match.awayTeam) ?? ELO_START;
				if ((EVALUATION_SEASONS as readonly string[]).includes(match.season)) {
					addPick(
						eloPicks,
						match,
						homeRating + ELO_HOME_ADVANTAGE > awayRating ? "home" : "away",
						null,
					);
				}
				const expectedHome =
					1 /
					(1 + 10 ** ((awayRating - (homeRating + ELO_HOME_ADVANTAGE)) / 400));
				const actualHome =
					match.outcome === "home" ? 1 : match.outcome === "draw" ? 0.5 : 0;
				const delta = ELO_K * (actualHome - expectedHome);
				eloDeltas.set(
					match.homeTeam,
					(eloDeltas.get(match.homeTeam) ?? 0) + delta,
				);
				eloDeltas.set(
					match.awayTeam,
					(eloDeltas.get(match.awayTeam) ?? 0) - delta,
				);
			}
			for (const [team, delta] of eloDeltas) {
				ratings.set(team, (ratings.get(team) ?? ELO_START) + delta);
			}
		}

		const alwaysHome: PickRecord[] = evaluationMatches.map((match) => ({
			eventId: match.eventId,
			season: match.season,
			selection: "home",
			edge: null,
			oddsTaken: match.pre[0],
			oddsClose: match.closing[0],
			won: match.outcome === "home",
		}));
		const favourites: PickRecord[] = evaluationMatches.map((match) => {
			const selection = favourite(match);
			return {
				eventId: match.eventId,
				season: match.season,
				selection,
				edge: null,
				oddsTaken: match.pre[outcomeIndex(selection)],
				oddsClose: match.closing[outcomeIndex(selection)],
				won: match.outcome === selection,
			};
		});

		const taxRate = config.withholdingTaxRate;
		const primarySummary = summarizePicks(primaryPicks, taxRate);
		const primaryLogClv = primaryPicks.map((pick) =>
			logClv({ oddsTaken: pick.oddsTaken, oddsClose: pick.oddsClose }),
		);
		if (primaryLogClv.some((value) => value === null)) {
			throw new Error("A primary pick has invalid CLV");
		}
		const logClvValues = primaryLogClv as number[];
		const bootstrap = bootstrapMeanConfidenceInterval(logClvValues, {
			resamples: BOOTSTRAP_RESAMPLES,
			confidence: 0.95,
			seed: BOOTSTRAP_SEED,
		});
		if (bootstrap === null) {
			throw new Error("Cannot bootstrap an empty primary pick set");
		}

		const minPickGate = primarySummary.pickCount >= 100;
		const clvGate = bootstrap.lower > 0;
		const roiGate = primarySummary.roi !== null && primarySummary.roi > 0;
		const halvesGate = EVALUATION_SEASONS.every(
			(season) => (primarySummary.halfRois[season] ?? -Infinity) >= 0,
		);
		const gate = {
			minimumPicks: minPickGate,
			clvLowerBoundPositive: clvGate,
			roiPositive: roiGate,
			bothHalvesNonNegative: halvesGate,
		};
		const passed = Object.values(gate).every(Boolean);

		const result = {
			preRegistration: "docs/VALIDATION.md",
			generatedAt: new Date().toISOString(),
			bookmaker: BOOKMAKER,
			evaluationSeasons: EVALUATION_SEASONS,
			evaluationMatchCount: evaluationMatches.length,
			fitCount,
			taxRate,
			primary: {
				...primarySummary,
				bootstrapLogClv: bootstrap,
				gate,
				passed,
			},
			baselines: {
				marketNoVig: probabilityMetrics(evaluationMatches),
				alwaysHome: summarizePicks(alwaysHome, taxRate),
				favourite: summarizePicks(favourites, taxRate),
				elo: summarizePicks(eloPicks, taxRate),
			},
		};

		writeFileSync(OUTPUT_PATH, `${JSON.stringify(result, null, 2)}\n`);
		console.log(JSON.stringify(result, null, 2));
	} finally {
		await client.end();
	}
}

await main();
