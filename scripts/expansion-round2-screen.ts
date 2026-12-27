import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";

import {
	bootstrapMeanInference,
	DEFAULT_PAPER_BANKROLL_UNITS,
	dixonColesOutcomeProbabilities,
	fitDixonColesRho,
	fitPoissonModel,
	holmBonferroniAdjust,
	logClv,
	meanImpliedProbabilityClv,
	meanLogClv,
	noVigProbabilities,
	type OneX2Outcome,
	paperProfitUnits,
	poissonOutcomeProbabilities,
	poissonOverUnderProbabilities,
	selectMaximumEdgePick,
} from "@koboodds/core";

const FOOTBALL_PATH = "research/data/all-euro-matches.jsonl";
const ROUND_ONE_RESULT_PATH = "research/data/expansion-screen-result.json";
const OUTPUT_PATH = "research/data/expansion2-screen-result.json";

const BOOTSTRAP_RESAMPLES = 10_000;
const BOOTSTRAP_SEED = 20261228;
const BOOTSTRAP_CONFIDENCE = 0.95;
const FAMILY_WISE_ALPHA = 0.05;
const ROUND_TAX_RATE = 0;
const EVALUATION_SEASONS = ["2024-2025", "2025-2026"] as const;
const TIME_WEIGHT_HALF_LIFE_DAYS = 365;
const TOP_FIVE_DIVISIONS = ["E0", "SP1", "I1", "D1", "F1"] as const;

const DIVISION_NAMES: Record<string, string> = {
	E0: "English Premier League",
	SP1: "Spanish La Liga",
	I1: "Italian Serie A",
	D1: "German Bundesliga",
	F1: "French Ligue 1",
};

interface FootballRow {
	season: string;
	division: string;
	date: string;
	time: string;
	homeTeam: string;
	awayTeam: string;
	homeGoals: number | null;
	awayGoals: number | null;
	outcome: OneX2Outcome | null;
	pre: number[] | null;
	closing: number[] | null;
	ou25: number[] | null;
	closingOu25: number[] | null;
	best: number[] | null;
	closingBest: number[] | null;
}

type Selection = "home" | "draw" | "away" | "over" | "under";
type Direction = "ou25" | "time-weighted" | "dixon-coles" | "best-price";

interface PickRecord {
	candidateId: string;
	eventId: string;
	half: string;
	selection: Selection;
	oddsTaken: number;
	oddsClose: number;
	won: boolean;
	edge: number | null;
}

interface Candidate {
	id: string;
	direction: Direction;
	label: string;
	role: "league" | "pooled";
	picks: PickRecord[];
	evaluationEvents: number;
	diagnostics?: {
		rhoAverage: number | null;
		rhoMin: number | null;
		rhoMax: number | null;
		skippedDixonColesMatches: number;
	};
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

interface EvaluatedCandidate extends Candidate {
	summary: PickSummary;
	bootstrap: {
		mean: number;
		lower: number;
		upper: number;
		resamples: number;
		oneSidedPValue: number;
	} | null;
	round2HolmAdjustedPValue: number | null;
	combinedHolmAdjustedPValue: number | null;
	gate: {
		minimumPicks: boolean;
		clvLowerBoundPositive: boolean;
		roiPositive: boolean;
		bothHalvesNonNegative: boolean;
		round2HolmSignificant: boolean;
		combinedHolmSignificant: boolean;
		passed: boolean;
	};
}

interface RoundOneResult {
	candidates: Array<{
		id: string;
		bootstrap: { oneSidedPValue: number } | null;
		summary: {
			pickCount: number;
			roi: number | null;
			meanLogClv: number | null;
		};
	}>;
}

function readFootballRows(): FootballRow[] {
	return readFileSync(FOOTBALL_PATH, "utf8")
		.split("\n")
		.filter((line) => line.trim().length > 0)
		.map((line) => JSON.parse(line) as FootballRow);
}

function isEvaluationSeason(season: string): boolean {
	return (EVALUATION_SEASONS as readonly string[]).includes(season);
}

function validResult(row: FootballRow): boolean {
	return (
		row.outcome !== null && row.homeGoals !== null && row.awayGoals !== null
	);
}

function validPair(
	first: readonly number[] | null,
	second: readonly number[] | null,
	expectedLength: number,
): boolean {
	if (first === null || second === null) {
		return false;
	}
	if (first.length !== expectedLength || second.length !== expectedLength) {
		return false;
	}
	return [...first, ...second].every(
		(value) => Number.isFinite(value) && value > 1,
	);
}

function dateMs(date: string): number {
	return Date.parse(`${date}T00:00:00.000Z`);
}

function selectionIndex(selection: Selection): number {
	switch (selection) {
		case "home":
		case "over":
			return 0;
		case "draw":
			return 1;
		case "away":
		case "under":
			return 2;
	}
}

function summarize(picks: readonly PickRecord[], taxRate: number): PickSummary {
	const profits = picks.map((pick) => {
		const profit = paperProfitUnits({
			stakeUnits: 1,
			decimalOdds: pick.oddsTaken,
			won: pick.won,
			withholdingTaxRate: taxRate,
		});
		if (profit === null) {
			throw new Error(`Could not settle pick ${pick.eventId}`);
		}
		return profit;
	});
	const totalProfitUnits = profits.reduce((sum, value) => sum + value, 0);
	const halfRois: Record<string, number | null> = {};
	for (const season of EVALUATION_SEASONS) {
		const seasonPicks = picks.filter((pick) => pick.half === season);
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

function evaluateCandidate(candidate: Candidate): EvaluatedCandidate {
	const summary = summarize(candidate.picks, ROUND_TAX_RATE);
	const values = candidate.picks.map((pick) =>
		logClv({ oddsTaken: pick.oddsTaken, oddsClose: pick.oddsClose }),
	);
	if (values.some((value) => value === null)) {
		throw new Error(`Invalid CLV for candidate ${candidate.id}`);
	}
	const bootstrap =
		values.length === 0
			? null
			: bootstrapMeanInference(values as number[], {
					resamples: BOOTSTRAP_RESAMPLES,
					confidence: BOOTSTRAP_CONFIDENCE,
					seed: BOOTSTRAP_SEED,
				});
	const gateBase = {
		minimumPicks: summary.pickCount >= 100,
		clvLowerBoundPositive: bootstrap !== null && bootstrap.lower > 0,
		roiPositive: summary.roi !== null && summary.roi > 0,
		bothHalvesNonNegative: EVALUATION_SEASONS.every(
			(season) => (summary.halfRois[season] ?? Number.NEGATIVE_INFINITY) >= 0,
		),
	};
	return {
		...candidate,
		summary,
		bootstrap: bootstrap === null ? null : { ...bootstrap },
		round2HolmAdjustedPValue: null,
		combinedHolmAdjustedPValue: null,
		gate: {
			...gateBase,
			round2HolmSignificant: false,
			combinedHolmSignificant: false,
			passed: false,
		},
	};
}

function makeFootballPicks(
	candidateId: string,
	row: FootballRow,
	selection: OneX2Outcome,
	oddsTaken: number,
	oddsClose: number,
	edge: number,
): PickRecord {
	return {
		candidateId,
		eventId: `${row.division}|${row.season}|${row.date}|${row.homeTeam}|${row.awayTeam}`,
		half: row.season,
		selection,
		oddsTaken,
		oddsClose,
		won: row.outcome === selection,
		edge,
	};
}

function screenDivision(
	division: string,
	rows: readonly FootballRow[],
): Candidate[] {
	const all = rows
		.filter((row) => row.division === division && validResult(row))
		.sort((left, right) =>
			left.date === right.date
				? left.time.localeCompare(right.time)
				: left.date.localeCompare(right.date),
		);
	const evaluation = all.filter((row) => isEvaluationSeason(row.season));
	for (const row of evaluation) {
		if (
			!validPair(row.pre, row.closing, 3) ||
			!validPair(row.ou25, row.closingOu25, 2) ||
			!validPair(row.best, row.closingBest, 3)
		) {
			throw new Error(
				`Incomplete top-five market row: ${row.division} ${row.date}`,
			);
		}
	}
	const evaluationByDate = new Map<string, FootballRow[]>();
	for (const row of evaluation) {
		const bucket = evaluationByDate.get(row.date) ?? [];
		bucket.push(row);
		evaluationByDate.set(row.date, bucket);
	}
	const dates = [...evaluationByDate.keys()].sort();

	const pou25: PickRecord[] = [];
	const ptimeWeighted: PickRecord[] = [];
	const pdixonColes: PickRecord[] = [];
	const pbestPrice: PickRecord[] = [];
	const rhoValues: number[] = [];
	let skippedDixonColes = 0;

	for (const date of dates) {
		let cutoff = 0;
		while (cutoff < all.length && all[cutoff]!.date < date) {
			cutoff += 1;
		}
		const earlier = all.slice(0, cutoff);
		const training = earlier.map((row) => ({
			homeTeam: row.homeTeam,
			awayTeam: row.awayTeam,
			homeGoals: row.homeGoals!,
			awayGoals: row.awayGoals!,
		}));
		const trainingWithWeights = earlier.map((row) => ({
			homeTeam: row.homeTeam,
			awayTeam: row.awayTeam,
			homeGoals: row.homeGoals!,
			awayGoals: row.awayGoals!,
			weight:
				0.5 **
				((dateMs(date) - dateMs(row.date)) /
					(86_400_000 * TIME_WEIGHT_HALF_LIFE_DAYS)),
		}));
		if (training.length === 0) {
			throw new Error(`No training data before ${date} in ${division}`);
		}

		const baseModel = fitPoissonModel(training);
		const weightedModel = fitPoissonModel(trainingWithWeights);
		const rho = fitDixonColesRho(training, baseModel);
		rhoValues.push(rho);

		for (const row of evaluationByDate.get(date) ?? []) {
			const fair1x2 = noVigProbabilities(row.pre!);
			if (fair1x2 === null || fair1x2.length !== 3) {
				throw new Error(`Invalid 1X2 no-vig for ${division} ${date}`);
			}
			const fair = {
				home: fair1x2[0]!,
				draw: fair1x2[1]!,
				away: fair1x2[2]!,
			};

			const baseProbabilities = poissonOutcomeProbabilities(
				baseModel,
				row.homeTeam,
				row.awayTeam,
			);
			const basePick = selectMaximumEdgePick(baseProbabilities, fair);
			if (basePick !== null) {
				const index = selectionIndex(basePick.selection);
				const bestTaken = row.best![index]!;
				const bestClose = row.closingBest![index]!;
				pbestPrice.push(
					makeFootballPicks(
						`best-price:${division}`,
						row,
						basePick.selection,
						bestTaken,
						bestClose,
						basePick.edge,
					),
				);
			}

			const fairOu = noVigProbabilities(row.ou25!);
			if (fairOu === null || fairOu.length !== 2) {
				throw new Error(`Invalid O/U no-vig for ${division} ${date}`);
			}
			const ou = poissonOverUnderProbabilities(
				baseModel,
				row.homeTeam,
				row.awayTeam,
			);
			const ouPick = selectMaximumEdgePick(
				{ home: ou.over, draw: 0, away: ou.under },
				{ home: fairOu[0]!, draw: 0, away: fairOu[1]! },
			);
			if (ouPick !== null) {
				const selection: Selection =
					ouPick.selection === "home" ? "over" : "under";
				const index = selection === "over" ? 0 : 1;
				const totalGoals = row.homeGoals! + row.awayGoals!;
				pou25.push({
					candidateId: `ou25:${division}`,
					eventId: `${division}|${row.season}|${row.date}|${row.homeTeam}|${row.awayTeam}`,
					half: row.season,
					selection,
					oddsTaken: row.ou25![index]!,
					oddsClose: row.closingOu25![index]!,
					won: selection === "over" ? totalGoals > 2.5 : totalGoals < 2.5,
					edge: ouPick.edge,
				});
			}

			const weightedProbabilities = poissonOutcomeProbabilities(
				weightedModel,
				row.homeTeam,
				row.awayTeam,
			);
			const weightedPick = selectMaximumEdgePick(weightedProbabilities, fair);
			if (weightedPick !== null) {
				const index = selectionIndex(weightedPick.selection);
				ptimeWeighted.push(
					makeFootballPicks(
						`time-weighted:${division}`,
						row,
						weightedPick.selection,
						row.pre![index]!,
						row.closing![index]!,
						weightedPick.edge,
					),
				);
			}

			const dcProbabilities = dixonColesOutcomeProbabilities(
				baseModel,
				row.homeTeam,
				row.awayTeam,
				rho,
			);
			if (dcProbabilities === null) {
				skippedDixonColes += 1;
				continue;
			}
			const dcPick = selectMaximumEdgePick(dcProbabilities, fair);
			if (dcPick !== null) {
				const index = selectionIndex(dcPick.selection);
				pdixonColes.push(
					makeFootballPicks(
						`dixon-coles:${division}`,
						row,
						dcPick.selection,
						row.pre![index]!,
						row.closing![index]!,
						dcPick.edge,
					),
				);
			}
		}
	}

	const rhoAverage =
		rhoValues.length === 0
			? null
			: rhoValues.reduce((sum, value) => sum + value, 0) / rhoValues.length;
	const diagnostics = {
		rhoAverage,
		rhoMin: rhoValues.length === 0 ? null : Math.min(...rhoValues),
		rhoMax: rhoValues.length === 0 ? null : Math.max(...rhoValues),
		skippedDixonColesMatches: skippedDixonColes,
	};
	console.log(
		`round2 ${division}: eval=${evaluation.length}, rho avg=${rhoAverage?.toFixed(4)}, skipped DC=${skippedDixonColes}; picks OU=${pou25.length} TW=${ptimeWeighted.length} DC=${pdixonColes.length} BP=${pbestPrice.length}`,
	);
	return [
		{
			id: `ou25:${division}`,
			direction: "ou25",
			label: `${division} — ${DIVISION_NAMES[division]} over/under 2.5 (Poisson)`,
			role: "league",
			picks: pou25,
			evaluationEvents: evaluation.length,
		},
		{
			id: `time-weighted:${division}`,
			direction: "time-weighted",
			label: `${division} — ${DIVISION_NAMES[division]} 1X2 (365-day half-life Poisson)`,
			role: "league",
			picks: ptimeWeighted,
			evaluationEvents: evaluation.length,
		},
		{
			id: `dixon-coles:${division}`,
			direction: "dixon-coles",
			label: `${division} — ${DIVISION_NAMES[division]} 1X2 (Dixon–Coles low-score)`,
			role: "league",
			picks: pdixonColes,
			evaluationEvents: evaluation.length,
			diagnostics,
		},
		{
			id: `best-price:${division}`,
			direction: "best-price",
			label: `${division} — ${DIVISION_NAMES[division]} 1X2 at best listed price`,
			role: "league",
			picks: pbestPrice,
			evaluationEvents: evaluation.length,
		},
	];
}

function poolDirection(
	direction: Direction,
	label: string,
	leagues: readonly Candidate[],
): Candidate {
	const picks = leagues
		.filter((candidate) => candidate.direction === direction)
		.flatMap((candidate) => candidate.picks);
	return {
		id: `${direction}:pooled`,
		direction,
		label,
		role: "pooled",
		picks,
		evaluationEvents: leagues
			.filter((candidate) => candidate.direction === direction)
			.reduce((sum, candidate) => sum + candidate.evaluationEvents, 0),
	};
}

function main(): void {
	const rows = readFootballRows();
	const divisionResults = TOP_FIVE_DIVISIONS.map((division) =>
		screenDivision(division, rows),
	);
	const leagueCandidates = divisionResults.flat();
	const pooledCandidates = [
		poolDirection(
			"ou25",
			"Pooled top-five — over/under 2.5 (Poisson)",
			leagueCandidates,
		),
		poolDirection(
			"time-weighted",
			"Pooled top-five — 1X2 (365-day half-life Poisson)",
			leagueCandidates,
		),
		poolDirection(
			"dixon-coles",
			"Pooled top-five — 1X2 (Dixon–Coles low-score)",
			leagueCandidates,
		),
		poolDirection(
			"best-price",
			"Pooled top-five — 1X2 at best listed price",
			leagueCandidates,
		),
	];
	const candidates = [...leagueCandidates, ...pooledCandidates];
	if (candidates.length !== 24) {
		throw new Error(
			`Expected 24 round-2 candidates, found ${candidates.length}`,
		);
	}

	const evaluations = candidates.map(evaluateCandidate);
	const round2Adjusted = holmBonferroniAdjust(
		evaluations.map((candidate) => candidate.bootstrap?.oneSidedPValue ?? 1),
	);
	for (let index = 0; index < evaluations.length; index += 1) {
		evaluations[index]!.round2HolmAdjustedPValue = round2Adjusted[index] ?? 1;
	}

	const roundOneBytes = readFileSync(ROUND_ONE_RESULT_PATH);
	const roundOneHash = createHash("sha256").update(roundOneBytes).digest("hex");
	const roundOne = JSON.parse(roundOneBytes.toString("utf8")) as RoundOneResult;
	if (roundOne.candidates.length !== 29) {
		throw new Error(
			`Expected 29 round-1 candidates, found ${roundOne.candidates.length}`,
		);
	}
	const allPValues = [
		...roundOne.candidates.map(
			(candidate) => candidate.bootstrap?.oneSidedPValue ?? 1,
		),
		...evaluations.map((candidate) => candidate.bootstrap?.oneSidedPValue ?? 1),
	];
	const combinedAdjusted = holmBonferroniAdjust(allPValues);
	const offset = roundOne.candidates.length;
	for (let index = 0; index < evaluations.length; index += 1) {
		const candidate = evaluations[index]!;
		candidate.combinedHolmAdjustedPValue =
			combinedAdjusted[offset + index] ?? 1;
		candidate.gate.round2HolmSignificant =
			candidate.round2HolmAdjustedPValue !== null &&
			candidate.round2HolmAdjustedPValue < FAMILY_WISE_ALPHA;
		candidate.gate.combinedHolmSignificant =
			candidate.combinedHolmAdjustedPValue !== null &&
			candidate.combinedHolmAdjustedPValue < FAMILY_WISE_ALPHA;
		candidate.gate.passed =
			candidate.gate.minimumPicks &&
			candidate.gate.clvLowerBoundPositive &&
			candidate.gate.roiPositive &&
			candidate.gate.bothHalvesNonNegative &&
			candidate.gate.combinedHolmSignificant;
	}

	const passingCandidates = evaluations.filter(
		(candidate) => candidate.gate.passed,
	);
	const result = {
		preRegistration: "docs/EXPANSION-2.md",
		generatedAt: new Date().toISOString(),
		taxRate: ROUND_TAX_RATE,
		bootstrap: {
			resamples: BOOTSTRAP_RESAMPLES,
			seed: BOOTSTRAP_SEED,
			confidence: BOOTSTRAP_CONFIDENCE,
		},
		round2FamilySize: evaluations.length,
		round1FamilySize: roundOne.candidates.length,
		combinedFamilySize: allPValues.length,
		familyWiseAlpha: FAMILY_WISE_ALPHA,
		method: "Holm-Bonferroni across all 53 round-1 + round-2 candidates",
		round1ResultPath: ROUND_ONE_RESULT_PATH,
		round1ResultSha256: roundOneHash,
		candidates: evaluations,
		passingCandidates: passingCandidates.map((candidate) => candidate.id),
		verdict:
			passingCandidates.length === 0
				? "EXPANSION 2 — NO EDGE — stop this round"
				: "LEAD — requires unchanged fresh 2026-27 confirmation",
	};
	writeFileSync(OUTPUT_PATH, `${JSON.stringify(result, null, 2)}\n`);
	console.log(
		JSON.stringify(
			{
				verdict: result.verdict,
				round2FamilySize: result.round2FamilySize,
				combinedFamilySize: result.combinedFamilySize,
				passingCandidates: result.passingCandidates,
				candidates: evaluations.map((candidate) => ({
					id: candidate.id,
					picks: candidate.summary.pickCount,
					roi: candidate.summary.roi,
					meanLogClv: candidate.summary.meanLogClv,
					ciLower: candidate.bootstrap?.lower ?? null,
					pValue: candidate.bootstrap?.oneSidedPValue ?? null,
					round2Holm: candidate.round2HolmAdjustedPValue,
					combinedHolm: candidate.combinedHolmAdjustedPValue,
					passed: candidate.gate.passed,
				})),
			},
			null,
			2,
		),
	);
}

main();
