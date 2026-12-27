import { readFileSync, writeFileSync } from "node:fs";

import {
	bootstrapMeanInference,
	DEFAULT_PAPER_BANKROLL_UNITS,
	fitPoissonModel,
	holmBonferroniAdjust,
	logClv,
	meanImpliedProbabilityClv,
	meanLogClv,
	noVigProbabilities,
	type OneX2Outcome,
	paperProfitUnits,
	poissonOutcomeProbabilities,
	selectMaximumEdgePick,
} from "@koboodds/core";

import { loadConfig } from "../src/config";

const FOOTBALL_PATH = "research/data/all-euro-matches.jsonl";
const PINNACLE_PATH = "research/data/pinnacle-2024-25.csv";
const OUTPUT_PATH = "research/data/expansion-screen-result.json";

const BOOTSTRAP_RESAMPLES = 10_000;
const BOOTSTRAP_SEED = 20261227;
const BOOTSTRAP_CONFIDENCE = 0.95;
const EVALUATION_SEASONS = ["2024-2025", "2025-2026"] as const;
const EXCLUDED_FOOTBALL_DIVISION = "E0";
const FAMILY_WISE_ALPHA = 0.05;

const ELO_START = 1500;
const ELO_K = 20;
const ELO_HOME_ADVANTAGE = 65;
const ELO_TENNIS_HOME_ADVANTAGE = 0;
const ELO_BURN_IN_FRACTION = 0.2;

const FOOTBALL_DIVISIONS = [
	"E1",
	"E2",
	"E3",
	"EC",
	"SC0",
	"SC1",
	"SC2",
	"SC3",
	"D1",
	"D2",
	"SP1",
	"SP2",
	"I1",
	"I2",
	"F1",
	"F2",
	"B1",
	"N1",
	"P1",
	"T1",
	"G1",
] as const;

const DIVISION_NAMES: Record<string, string> = {
	E1: "English Championship",
	E2: "English League One",
	E3: "English League Two",
	EC: "English National League",
	SC0: "Scottish Premiership",
	SC1: "Scottish Championship",
	SC2: "Scottish League One",
	SC3: "Scottish League Two",
	D1: "German Bundesliga",
	D2: "German 2. Bundesliga",
	SP1: "Spanish La Liga",
	SP2: "Spanish Segunda División",
	I1: "Italian Serie A",
	I2: "Italian Serie B",
	F1: "French Ligue 1",
	F2: "French Ligue 2",
	B1: "Belgian Pro League",
	N1: "Dutch Eredivisie",
	P1: "Portuguese Primeira Liga",
	T1: "Turkish Süper Lig",
	G1: "Greek Super League",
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
}

type Selection = "home" | "draw" | "away";

interface PickRecord {
	candidateId: string;
	eventId: string;
	eventTime: string;
	half: string;
	selection: Selection;
	oddsTaken: number;
	oddsClose: number;
	won: boolean;
	edge: number | null;
}

interface Candidate {
	id: string;
	family: "football" | "cross-sport";
	label: string;
	role: "division" | "sport" | "pooled";
	picks: PickRecord[];
	evaluationEvents: number;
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
	holmAdjustedPValue: number | null;
	gate: {
		minimumPicks: boolean;
		clvLowerBoundPositive: boolean;
		roiPositive: boolean;
		bothHalvesNonNegative: boolean;
		holmSignificant: boolean;
		passed: boolean;
	};
}

interface PinnacleEvent {
	matchId: string;
	league: string;
	startTime: string;
	home: string;
	away: string;
	result: "home" | "away";
	openHome: number;
	openAway: number;
	closeHome: number;
	closeAway: number;
}

interface SportDefinition {
	id: string;
	league: string;
	label: string;
	homeAdvantage: number;
}

const SPORT_DEFINITIONS: SportDefinition[] = [
	{
		id: "nfl",
		league: "NFL",
		label: "NFL (American football)",
		homeAdvantage: ELO_HOME_ADVANTAGE,
	},
	{
		id: "nba",
		league: "NBA",
		label: "NBA (basketball)",
		homeAdvantage: ELO_HOME_ADVANTAGE,
	},
	{
		id: "mlb",
		league: "MLB",
		label: "MLB (baseball)",
		homeAdvantage: ELO_HOME_ADVANTAGE,
	},
	{
		id: "nhl",
		league: "NHL",
		label: "NHL (ice hockey)",
		homeAdvantage: ELO_HOME_ADVANTAGE,
	},
	{
		id: "atp",
		league: "ATP Tour (singles)",
		label: "ATP Tour singles (tennis)",
		homeAdvantage: ELO_TENNIS_HOME_ADVANTAGE,
	},
	{
		id: "wta",
		league: "WTA Tour (singles)",
		label: "WTA Tour singles (tennis)",
		homeAdvantage: ELO_TENNIS_HOME_ADVANTAGE,
	},
];

function parseCsvRows(text: string): string[][] {
	const rows: string[][] = [];
	let row: string[] = [];
	let field = "";
	let inQuotes = false;
	const input = text.replace(/^\uFEFF/, "");
	for (let index = 0; index < input.length; index += 1) {
		const character = input[index];
		if (inQuotes) {
			if (character === '"' && input[index + 1] === '"') {
				field += '"';
				index += 1;
			} else if (character === '"') {
				inQuotes = false;
			} else {
				field += character;
			}
			continue;
		}
		if (character === '"') {
			inQuotes = true;
		} else if (character === ",") {
			row.push(field);
			field = "";
		} else if (character === "\n") {
			row.push(field);
			rows.push(row);
			row = [];
			field = "";
		} else if (character !== "\r") {
			field += character;
		}
	}
	if (field.length > 0 || row.length > 0) {
		row.push(field);
		rows.push(row);
	}
	return rows.filter((fields) =>
		fields.some((value) => value.trim().length > 0),
	);
}

function parseNumberOrNull(value: string): number | null {
	const number = Number(value);
	return value.trim() !== "" && Number.isFinite(number) ? number : null;
}

function isEvaluationSeason(season: string): boolean {
	return (EVALUATION_SEASONS as readonly string[]).includes(season);
}

function readFootballRows(): FootballRow[] {
	return readFileSync(FOOTBALL_PATH, "utf8")
		.split("\n")
		.filter((line) => line.trim().length > 0)
		.map((line) => JSON.parse(line) as FootballRow);
}

function validFootballResult(row: FootballRow): boolean {
	return (
		row.outcome !== null && row.homeGoals !== null && row.awayGoals !== null
	);
}

function validFootballOdds(row: FootballRow): boolean {
	if (row.pre === null || row.closing === null) {
		return false;
	}
	if (row.pre.length !== 3 || row.closing.length !== 3) {
		return false;
	}
	return [...row.pre, ...row.closing].every(
		(value) => Number.isFinite(value) && value > 1,
	);
}

function fairProbabilities(
	values: readonly number[] | null,
): { home: number; draw: number; away: number } | null {
	if (values === null) {
		return null;
	}
	const probabilities = noVigProbabilities(values);
	if (probabilities === null || probabilities.length !== 3) {
		return null;
	}
	return {
		home: probabilities[0]!,
		draw: probabilities[1]!,
		away: probabilities[2]!,
	};
}

function indexOfSelection(selection: Selection): number {
	return selection === "home" ? 0 : selection === "draw" ? 1 : 2;
}

function summarizePicks(
	picks: readonly PickRecord[],
	taxRate: number,
	expectedHalves: readonly string[],
): PickSummary {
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
	for (const half of expectedHalves) {
		const halfPicks = picks.filter((pick) => pick.half === half);
		const halfProfit = halfPicks.reduce(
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
		halfRois[half] =
			halfPicks.length === 0 ? null : halfProfit / halfPicks.length;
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

function evaluateCandidate(
	candidate: Candidate,
	taxRate: number,
	expectedHalves: readonly string[],
): EvaluatedCandidate {
	const summary = summarizePicks(candidate.picks, taxRate, expectedHalves);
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
	if (bootstrap === null && values.length > 0) {
		throw new Error(`Could not bootstrap candidate ${candidate.id}`);
	}
	const gateBase = {
		minimumPicks: summary.pickCount >= 100,
		clvLowerBoundPositive: bootstrap !== null && bootstrap.lower > 0,
		roiPositive: summary.roi !== null && summary.roi > 0,
		bothHalvesNonNegative: expectedHalves.every(
			(half) => (summary.halfRois[half] ?? Number.NEGATIVE_INFINITY) >= 0,
		),
	};
	return {
		...candidate,
		summary,
		bootstrap: bootstrap === null ? null : { ...bootstrap },
		holmAdjustedPValue: null,
		gate: {
			...gateBase,
			holmSignificant: false,
			passed: false,
		},
	};
}

function applyHolm(candidates: EvaluatedCandidate[], alpha: number): void {
	const adjusted = holmBonferroniAdjust(
		candidates.map((candidate) => candidate.bootstrap?.oneSidedPValue ?? 1),
	);
	for (let index = 0; index < candidates.length; index += 1) {
		const candidate = candidates[index]!;
		candidate.holmAdjustedPValue = adjusted[index] ?? 1;
		candidate.gate.holmSignificant = candidate.holmAdjustedPValue < alpha;
		candidate.gate.passed =
			candidate.gate.minimumPicks &&
			candidate.gate.clvLowerBoundPositive &&
			candidate.gate.roiPositive &&
			candidate.gate.bothHalvesNonNegative &&
			candidate.gate.holmSignificant;
	}
}

function screenFootballDivision(
	division: string,
	rows: readonly FootballRow[],
): Candidate {
	const divisionRows = rows
		.filter((row) => row.division === division && validFootballResult(row))
		.sort((left, right) =>
			left.date === right.date
				? left.time.localeCompare(right.time)
				: left.date.localeCompare(right.date),
		);
	const evaluationRows = divisionRows.filter(
		(row) => isEvaluationSeason(row.season) && validFootballOdds(row),
	);
	const evaluationByDate = new Map<string, FootballRow[]>();
	for (const row of evaluationRows) {
		const bucket = evaluationByDate.get(row.date) ?? [];
		bucket.push(row);
		evaluationByDate.set(row.date, bucket);
	}
	const dates = [...evaluationByDate.keys()].sort();
	const picks: PickRecord[] = [];
	let fitCount = 0;

	for (const date of dates) {
		let cutoff = 0;
		while (cutoff < divisionRows.length && divisionRows[cutoff]!.date < date) {
			cutoff += 1;
		}
		const training = divisionRows.slice(0, cutoff).map((row) => ({
			homeTeam: row.homeTeam,
			awayTeam: row.awayTeam,
			homeGoals: row.homeGoals!,
			awayGoals: row.awayGoals!,
		}));
		if (training.length === 0) {
			throw new Error(`No training data before ${date} in ${division}`);
		}
		const model = fitPoissonModel(training);
		fitCount += 1;
		for (const row of evaluationByDate.get(date) ?? []) {
			const modelProbabilities = poissonOutcomeProbabilities(
				model,
				row.homeTeam,
				row.awayTeam,
			);
			const fair = fairProbabilities(row.pre);
			if (fair === null) {
				throw new Error(`Invalid no-vig market for ${division} ${row.date}`);
			}
			const pick = selectMaximumEdgePick(modelProbabilities, fair);
			if (pick === null) {
				continue;
			}
			const oddsIndex = indexOfSelection(pick.selection);
			picks.push({
				candidateId: `football:${division}`,
				eventId: `${division}|${row.season}|${row.date}|${row.homeTeam}|${row.awayTeam}`,
				eventTime: `${row.date}T${row.time}`,
				half: row.season,
				selection: pick.selection,
				oddsTaken: row.pre![oddsIndex]!,
				oddsClose: row.closing![oddsIndex]!,
				won: row.outcome === pick.selection,
				edge: pick.edge,
			});
		}
	}

	console.log(
		`football ${division}: ${evaluationRows.length} evaluation matches, ${picks.length} picks, ${fitCount} fits`,
	);
	return {
		id: `football:${division}`,
		family: "football",
		label: `${division} — ${DIVISION_NAMES[division] ?? division}`,
		role: "division",
		picks,
		evaluationEvents: evaluationRows.length,
	};
}

function readPinnacleEvents(): PinnacleEvent[] {
	const rows = parseCsvRows(readFileSync(PINNACLE_PATH, "utf8"));
	const headers = rows[0] ?? [];
	const index = new Map(headers.map((header, column) => [header, column]));
	const get = (row: string[], name: string): string =>
		row[index.get(name) ?? -1] ?? "";
	const events: PinnacleEvent[] = [];
	for (const row of rows.slice(1)) {
		const sport = get(row, "sport");
		if (sport === "Soccer") {
			continue;
		}
		const result = get(row, "result");
		if (result !== "home" && result !== "away") {
			continue;
		}
		const openHome = parseNumberOrNull(get(row, "open_home"));
		const openAway = parseNumberOrNull(get(row, "open_away"));
		const closeHome = parseNumberOrNull(get(row, "close_home"));
		const closeAway = parseNumberOrNull(get(row, "close_away"));
		const startTime = get(row, "start_time_utc");
		if (
			openHome === null ||
			openAway === null ||
			closeHome === null ||
			closeAway === null ||
			openHome <= 1 ||
			openAway <= 1 ||
			closeHome <= 1 ||
			closeAway <= 1 ||
			startTime === ""
		) {
			continue;
		}
		events.push({
			matchId: get(row, "match_id"),
			league: get(row, "league"),
			startTime,
			home: get(row, "home"),
			away: get(row, "away"),
			result,
			openHome,
			openAway,
			closeHome,
			closeAway,
		});
	}
	return events;
}

function eloExpectedHome(
	homeRating: number,
	awayRating: number,
	homeAdvantage: number,
): number {
	return 1 / (1 + 10 ** ((awayRating - (homeRating + homeAdvantage)) / 400));
}

function chronologicalHalves<Event>(
	events: readonly Event[],
	getTime: (event: Event) => string,
	getId: (event: Event) => string,
): Map<Event, "first" | "second"> {
	const sorted = [...events].sort(
		(left, right) =>
			getTime(left).localeCompare(getTime(right)) ||
			getId(left).localeCompare(getId(right)),
	);
	const times = [...new Set(sorted.map((event) => getTime(event)))];
	const byTime = new Map<string, Event[]>();
	for (const event of sorted) {
		const bucket = byTime.get(getTime(event)) ?? [];
		bucket.push(event);
		byTime.set(getTime(event), bucket);
	}
	const threshold = Math.ceil(sorted.length / 2);
	const halfByEvent = new Map<Event, "first" | "second">();
	let seen = 0;
	let inFirst = true;
	for (const time of times) {
		if (inFirst && seen >= threshold) {
			inFirst = false;
		}
		const bucket = byTime.get(time)!;
		for (const event of bucket) {
			halfByEvent.set(event, inFirst ? "first" : "second");
		}
		seen += bucket.length;
	}
	return halfByEvent;
}

function screenSport(
	definition: SportDefinition,
	events: readonly PinnacleEvent[],
): Candidate {
	const competition = events
		.filter((event) => event.league === definition.league)
		.sort(
			(left, right) =>
				left.startTime.localeCompare(right.startTime) ||
				left.matchId.localeCompare(right.matchId),
		);
	const times = [...new Set(competition.map((event) => event.startTime))];
	const byTime = new Map<string, PinnacleEvent[]>();
	for (const event of competition) {
		const bucket = byTime.get(event.startTime) ?? [];
		bucket.push(event);
		byTime.set(event.startTime, bucket);
	}

	let burnInCount = 0;
	let burnInTimes = 0;
	const target = Math.ceil(competition.length * ELO_BURN_IN_FRACTION);
	while (burnInTimes < times.length && burnInCount < target) {
		burnInCount += byTime.get(times[burnInTimes]!)!.length;
		burnInTimes += 1;
	}
	const burnInTimeSet = new Set(times.slice(0, burnInTimes));
	const evaluationEvents = competition.filter(
		(event) => !burnInTimeSet.has(event.startTime),
	);
	const halfByEvent = chronologicalHalves(
		evaluationEvents,
		(event) => event.startTime,
		(event) => event.matchId,
	);

	const ratings = new Map<string, number>();
	const picks: PickRecord[] = [];
	for (const time of times) {
		const group = byTime.get(time)!;
		const deltas = new Map<string, number>();
		for (const event of group) {
			const homeRating = ratings.get(event.home) ?? ELO_START;
			const awayRating = ratings.get(event.away) ?? ELO_START;
			const expectedHome = eloExpectedHome(
				homeRating,
				awayRating,
				definition.homeAdvantage,
			);

			if (!burnInTimeSet.has(time)) {
				const fair = noVigProbabilities([event.openHome, event.openAway]);
				if (fair === null || fair.length !== 2) {
					throw new Error(`Invalid two-way market for ${event.matchId}`);
				}
				const pick = selectMaximumEdgePick(
					{ home: expectedHome, draw: 0, away: 1 - expectedHome },
					{ home: fair[0]!, draw: 0, away: fair[1]! },
				);
				if (pick !== null) {
					const side =
						pick.selection === "home"
							? {
									oddsTaken: event.openHome,
									oddsClose: event.closeHome,
								}
							: {
									oddsTaken: event.openAway,
									oddsClose: event.closeAway,
								};
					picks.push({
						candidateId: `sport:${definition.id}`,
						eventId: `${definition.id}|${event.matchId}`,
						eventTime: event.startTime,
						half: halfByEvent.get(event) ?? "first",
						selection: pick.selection as Selection,
						oddsTaken: side.oddsTaken,
						oddsClose: side.oddsClose,
						won: event.result === pick.selection,
						edge: pick.edge,
					});
				}
			}

			const actual = event.result === "home" ? 1 : 0;
			const delta = ELO_K * (actual - expectedHome);
			deltas.set(event.home, (deltas.get(event.home) ?? 0) + delta);
			deltas.set(event.away, (deltas.get(event.away) ?? 0) - delta);
		}
		for (const [team, delta] of deltas) {
			ratings.set(team, (ratings.get(team) ?? ELO_START) + delta);
		}
	}

	console.log(
		`sport ${definition.id}: ${competition.length} events, burn-in ${burnInCount}, evaluation ${evaluationEvents.length}, ${picks.length} picks`,
	);
	return {
		id: `sport:${definition.id}`,
		family: "cross-sport",
		label: definition.label,
		role: "sport",
		picks,
		evaluationEvents: evaluationEvents.length,
	};
}

function poolFootball(divisions: readonly Candidate[]): Candidate {
	const picks = divisions.flatMap((candidate) => candidate.picks);
	return {
		id: "football:pooled",
		family: "football",
		label: "Pooled all non-EPL football divisions",
		role: "pooled",
		picks,
		evaluationEvents: divisions.reduce(
			(sum, candidate) => sum + candidate.evaluationEvents,
			0,
		),
	};
}

function poolCrossSport(sports: readonly Candidate[]): Candidate {
	const allPicks = sports.flatMap((candidate) => candidate.picks);
	const halves = chronologicalHalves(
		allPicks,
		(pick) => pick.eventTime,
		(pick) => pick.eventId,
	);
	const picks = allPicks.map((pick) => ({
		...pick,
		half: halves.get(pick) ?? "first",
	}));
	return {
		id: "sport:pooled",
		family: "cross-sport",
		label: "Pooled all non-soccer sports",
		role: "pooled",
		picks,
		evaluationEvents: sports.reduce(
			(sum, candidate) => sum + candidate.evaluationEvents,
			0,
		),
	};
}

function main(): void {
	const config = loadConfig();
	const taxRate = config.withholdingTaxRate;
	const rows = readFootballRows();
	const dataDivisions = new Set(rows.map((row) => row.division));
	for (const division of FOOTBALL_DIVISIONS) {
		if (!dataDivisions.has(division)) {
			throw new Error(`Missing football division ${division}`);
		}
	}
	if (dataDivisions.has(EXCLUDED_FOOTBALL_DIVISION)) {
		console.log(
			"EPL division E0 is present in the raw data but excluded from the family",
		);
	}

	const divisionCandidates = FOOTBALL_DIVISIONS.map((division) =>
		screenFootballDivision(division, rows),
	);
	const footballCandidates = [
		...divisionCandidates,
		poolFootball(divisionCandidates),
	];

	const pinnacleEvents = readPinnacleEvents();
	if (pinnacleEvents.length !== 10_153) {
		throw new Error(
			`Expected 10,153 valid non-soccer Pinnacle events, found ${pinnacleEvents.length}`,
		);
	}
	const sportCandidates = SPORT_DEFINITIONS.map((definition) =>
		screenSport(definition, pinnacleEvents),
	);
	const crossSportCandidates = [
		...sportCandidates,
		poolCrossSport(sportCandidates),
	];

	const evaluations: EvaluatedCandidate[] = [
		...footballCandidates.map((candidate) =>
			evaluateCandidate(candidate, taxRate, [...EVALUATION_SEASONS]),
		),
		...crossSportCandidates.map((candidate) =>
			evaluateCandidate(candidate, taxRate, ["first", "second"]),
		),
	];
	applyHolm(evaluations, FAMILY_WISE_ALPHA);

	const passingCandidates = evaluations.filter(
		(candidate) => candidate.gate.passed,
	);
	const result = {
		preRegistration: "docs/EXPANSION.md",
		generatedAt: new Date().toISOString(),
		taxRate,
		bootstrap: {
			resamples: BOOTSTRAP_RESAMPLES,
			seed: BOOTSTRAP_SEED,
			confidence: BOOTSTRAP_CONFIDENCE,
			pValue: "(1 + resampled means <= 0) / (1 + resamples)",
		},
		familySize: evaluations.length,
		familyWiseAlpha: FAMILY_WISE_ALPHA,
		method: "Holm-Bonferroni across all pre-registered candidates",
		candidates: evaluations,
		passingCandidates: passingCandidates.map((candidate) => candidate.id),
		verdict:
			passingCandidates.length === 0
				? "EXPANSION — NO EDGE — stop this family"
				: "PASS — report to owner; no Phase 3 approval implied",
	};

	writeFileSync(OUTPUT_PATH, `${JSON.stringify(result, null, 2)}\n`);
	console.log(
		JSON.stringify(
			{
				verdict: result.verdict,
				familySize: result.familySize,
				passingCandidates: result.passingCandidates,
				candidates: evaluations.map((candidate) => ({
					id: candidate.id,
					picks: candidate.summary.pickCount,
					roi: candidate.summary.roi,
					meanLogClv: candidate.summary.meanLogClv,
					bootstrapLower: candidate.bootstrap?.lower ?? null,
					holmAdjustedPValue: candidate.holmAdjustedPValue,
					passed: candidate.gate.passed,
				})),
			},
			null,
			2,
		),
	);
}

main();
