import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";

import {
	bootstrapMeanInference,
	DEFAULT_PAPER_BANKROLL_UNITS,
	holmBonferroniAdjust,
	logClv,
	meanImpliedProbabilityClv,
	meanLogClv,
	noVigProbabilities,
	type OneX2Outcome,
	paperProfitUnits,
} from "@koboodds/core";

const DATA_PATH = "research/data/all-euro-matches.jsonl";
const ROUND_ONE_RESULT_PATH = "research/data/expansion-screen-result.json";
const ROUND_TWO_RESULT_PATH = "research/data/expansion2-screen-result.json";
const OUTPUT_PATH = "research/data/expansion3-screen-result.json";

const BOOTSTRAP_RESAMPLES = 10_000;
const BOOTSTRAP_SEED = 20261229;
const BOOTSTRAP_CONFIDENCE = 0.95;
const FAMILY_WISE_ALPHA = 0.05;
const TAX_RATE = 0;
const TOP_FIVE_DIVISIONS = ["E0", "SP1", "I1", "D1", "F1"] as const;
const EVALUATION_SEASONS = ["2024-2025", "2025-2026"] as const;

const EXPECTED_ROUND_ONE_SHA256 =
	"ceffa6b1418898afed8ee6b12bbc2062e75e2e19578f0209e396bcbd9258558b";
const EXPECTED_ROUND_TWO_SHA256 =
	"51677491d432020e7a8c3ae3b83df7fe79075d31203473436b3539faf63df9a9";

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
	best: number[] | null;
	closingBest: number[] | null;
	exchange: number[] | null;
	closingExchange: number[] | null;
	pinnacle: number[] | null;
	closingPinnacle: number[] | null;
}

type Direction =
	"exchange-b365" | "exchange-best" | "pinnacle-b365" | "pinnacle-best";
type PriceSource = "b365" | "best";
type SharpSource = "exchange" | "pinnacle";

interface SharpFamily {
	direction: Direction;
	sharp: SharpSource;
	price: PriceSource;
	label: string;
}

const FAMILIES: SharpFamily[] = [
	{
		direction: "exchange-b365",
		sharp: "exchange",
		price: "b365",
		label: "Betfair Exchange fair → B365 price",
	},
	{
		direction: "exchange-best",
		sharp: "exchange",
		price: "best",
		label: "Betfair Exchange fair → best listed price",
	},
	{
		direction: "pinnacle-b365",
		sharp: "pinnacle",
		price: "b365",
		label: "Pinnacle fair → B365 price",
	},
	{
		direction: "pinnacle-best",
		sharp: "pinnacle",
		price: "best",
		label: "Pinnacle fair → best listed price",
	},
];

interface PickRecord {
	candidateId: string;
	eventId: string;
	half: string;
	selection: OneX2Outcome;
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
	round3HolmAdjustedPValue: number | null;
	combinedHolmAdjustedPValue: number | null;
	gate: {
		minimumPicks: boolean;
		clvLowerBoundPositive: boolean;
		roiPositive: boolean;
		bothHalvesNonNegative: boolean;
		round3HolmSignificant: boolean;
		combinedHolmSignificant: boolean;
		passed: boolean;
	};
}

interface PriorResult {
	candidates: Array<{
		id: string;
		bootstrap: { oneSidedPValue: number } | null;
	}>;
}

function sha256(bytes: Buffer): string {
	return createHash("sha256").update(bytes).digest("hex");
}

function readFootballRows(): FootballRow[] {
	return readFileSync(DATA_PATH, "utf8")
		.split("\n")
		.filter((line) => line.trim().length > 0)
		.map((line) => JSON.parse(line) as FootballRow);
}

function validResult(row: FootballRow): boolean {
	return (
		row.outcome !== null && row.homeGoals !== null && row.awayGoals !== null
	);
}

function validPair(
	first: readonly number[] | null,
	second: readonly number[] | null,
): boolean {
	if (
		first === null ||
		second === null ||
		first.length !== 3 ||
		second.length !== 3
	) {
		return false;
	}
	return [...first, ...second].every(
		(value) => Number.isFinite(value) && value > 1,
	);
}

function oddsFor(
	row: FootballRow,
	source: PriceSource,
): {
	pre: number[] | null;
	closing: number[] | null;
} {
	return source === "b365"
		? { pre: row.pre, closing: row.closing }
		: { pre: row.best, closing: row.closingBest };
}

function sharpFor(
	row: FootballRow,
	source: SharpSource,
): {
	pre: number[] | null;
	closing: number[] | null;
} {
	return source === "exchange"
		? { pre: row.exchange, closing: row.closingExchange }
		: { pre: row.pinnacle, closing: row.closingPinnacle };
}

function isEligible(row: FootballRow, family: SharpFamily): boolean {
	if (!validResult(row)) {
		return false;
	}
	if (family.sharp === "exchange") {
		if (!(EVALUATION_SEASONS as readonly string[]).includes(row.season)) {
			return false;
		}
	} else if (row.season !== "2024-2025") {
		return false;
	}
	if (!validPair(oddsFor(row, "b365").pre, oddsFor(row, "b365").closing)) {
		return false;
	}
	if (!validPair(oddsFor(row, "best").pre, oddsFor(row, "best").closing)) {
		return false;
	}
	const sharp = sharpFor(row, family.sharp);
	if (!validPair(sharp.pre, sharp.closing)) {
		return false;
	}
	// Closing is required for eligibility but never used as a feature.
	return true;
}

function pickByExpectedValue(
	sharpProbabilities: readonly number[],
	prices: readonly number[],
): { index: 0 | 1 | 2; expectedValue: number; edge: number } | null {
	let bestIndex: 0 | 1 | 2 | null = null;
	let bestEv = Number.NEGATIVE_INFINITY;
	let bestProbability = Number.NEGATIVE_INFINITY;
	for (let index = 0; index < 3; index += 1) {
		const probability = sharpProbabilities[index] ?? 0;
		const price = prices[index] ?? 0;
		const ev = probability * price;
		if (ev > bestEv || (ev === bestEv && probability > bestProbability)) {
			bestIndex = index as 0 | 1 | 2;
			bestEv = ev;
			bestProbability = probability;
		}
	}
	if (bestIndex === null || !(bestEv > 1)) {
		return null;
	}
	return { index: bestIndex, expectedValue: bestEv, edge: bestEv - 1 };
}

function summarize(picks: readonly PickRecord[]): PickSummary {
	const profits = picks.map((pick) => {
		const profit = paperProfitUnits({
			stakeUnits: 1,
			decimalOdds: pick.oddsTaken,
			won: pick.won,
			withholdingTaxRate: TAX_RATE,
		});
		if (profit === null) {
			throw new Error(`Could not settle pick ${pick.eventId}`);
		}
		return profit;
	});
	const totalProfitUnits = profits.reduce((sum, value) => sum + value, 0);
	const halfRois: Record<string, number | null> = {};
	for (const half of ["first", "second"]) {
		const halfPicks = picks.filter((pick) => pick.half === half);
		const halfProfit = halfPicks.reduce(
			(sum, pick) =>
				sum +
				(paperProfitUnits({
					stakeUnits: 1,
					decimalOdds: pick.oddsTaken,
					won: pick.won,
					withholdingTaxRate: TAX_RATE,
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

function evaluateCandidate(candidate: Candidate): EvaluatedCandidate {
	const summary = summarize(candidate.picks);
	const values = candidate.picks.map((pick) =>
		logClv({ oddsTaken: pick.oddsTaken, oddsClose: pick.oddsClose }),
	);
	if (values.some((value) => value === null)) {
		throw new Error(`Invalid CLV for ${candidate.id}`);
	}
	const bootstrap =
		values.length === 0
			? null
			: bootstrapMeanInference(values as number[], {
					resamples: BOOTSTRAP_RESAMPLES,
					confidence: BOOTSTRAP_CONFIDENCE,
					seed: BOOTSTRAP_SEED,
				});
	return {
		...candidate,
		summary,
		bootstrap: bootstrap === null ? null : { ...bootstrap },
		round3HolmAdjustedPValue: null,
		combinedHolmAdjustedPValue: null,
		gate: {
			minimumPicks: summary.pickCount >= 100,
			clvLowerBoundPositive: bootstrap !== null && bootstrap.lower > 0,
			roiPositive: summary.roi !== null && summary.roi > 0,
			bothHalvesNonNegative: ["first", "second"].every(
				(half) => (summary.halfRois[half] ?? Number.NEGATIVE_INFINITY) >= 0,
			),
			round3HolmSignificant: false,
			combinedHolmSignificant: false,
			passed: false,
		},
	};
}

function candidateId(family: SharpFamily, division: string): string {
	return `sharp:${family.direction}:${division}`;
}

function evaluateDivision(
	division: string,
	rows: readonly FootballRow[],
	family: SharpFamily,
): Candidate[] {
	const divisionRows = rows.filter((row) => row.division === division);
	const eligible = divisionRows.filter((row) => isEligible(row, family));
	const eligibleSorted = [...eligible].sort(
		(left, right) =>
			left.date.localeCompare(right.date) ||
			left.time.localeCompare(right.time) ||
			left.homeTeam.localeCompare(right.homeTeam) ||
			left.awayTeam.localeCompare(right.awayTeam),
	);
	const halfByEvent = new Map<string, "first" | "second">();
	if (family.sharp === "pinnacle") {
		const split = Math.floor(eligibleSorted.length / 2);
		eligibleSorted.forEach((row, index) => {
			halfByEvent.set(
				`${row.division}|${row.season}|${row.date}|${row.homeTeam}|${row.awayTeam}`,
				index < split ? "first" : "second",
			);
		});
	}

	const picks: PickRecord[] = [];
	for (const row of eligible) {
		const sharp = sharpFor(row, family.sharp).pre;
		const prices = oddsFor(row, family.price);
		if (sharp === null || prices.pre === null || prices.closing === null) {
			throw new Error(`Eligibility bug for ${division} ${row.date}`);
		}
		const q = noVigProbabilities(sharp);
		if (q === null || q.length !== 3) {
			throw new Error(`Invalid sharp no-vig for ${division} ${row.date}`);
		}
		const pick = pickByExpectedValue(q, prices.pre);
		if (pick === null) {
			continue;
		}
		const selection = (["home", "draw", "away"] as const)[pick.index];
		picks.push({
			candidateId: candidateId(family, division),
			eventId: `${division}|${row.season}|${row.date}|${row.homeTeam}|${row.awayTeam}`,
			half:
				family.sharp === "exchange"
					? row.season === "2024-2025"
						? "first"
						: "second"
					: (halfByEvent.get(
							`${row.division}|${row.season}|${row.date}|${row.homeTeam}|${row.awayTeam}`,
						) ?? "first"),
			selection,
			oddsTaken: prices.pre[pick.index]!,
			oddsClose: prices.closing[pick.index]!,
			won: row.outcome === selection,
			edge: pick.edge,
		});
	}
	console.log(
		`round3 ${family.direction} ${division}: eligible=${eligible.length}, picks=${picks.length}`,
	);
	return [
		{
			id: candidateId(family, division),
			direction: family.direction,
			label: `${division} — ${DIVISION_NAMES[division]} — ${family.label}`,
			role: "league",
			picks,
			evaluationEvents: eligible.length,
		},
	];
}

function halfForPinnacleEvent(
	row: FootballRow,
	halves: Map<string, "first" | "second">,
): "first" | "second" {
	return (
		halves.get(
			`${row.division}|${row.season}|${row.date}|${row.homeTeam}|${row.awayTeam}`,
		) ?? "first"
	);
}

function poolFamily(
	family: SharpFamily,
	leagues: readonly Candidate[],
	rows: readonly FootballRow[],
): Candidate {
	const directionLeagues = leagues.filter(
		(candidate) =>
			candidate.picks[0]?.candidateId.includes(family.direction) ||
			candidate.id.startsWith(`sharp:${family.direction}:`),
	);
	let picks = directionLeagues.flatMap((candidate) => candidate.picks);
	if (family.sharp === "pinnacle") {
		const eligible = rows.filter(
			(row) => row.division in DIVISION_NAMES && isEligible(row, family),
		);
		eligible.sort(
			(left, right) =>
				left.date.localeCompare(right.date) ||
				left.time.localeCompare(right.time) ||
				left.division.localeCompare(right.division) ||
				left.homeTeam.localeCompare(right.homeTeam) ||
				left.awayTeam.localeCompare(right.awayTeam),
		);
		const split = Math.floor(eligible.length / 2);
		const halves = new Map<string, "first" | "second">();
		eligible.forEach((row, index) => {
			halves.set(
				`${row.division}|${row.season}|${row.date}|${row.homeTeam}|${row.awayTeam}`,
				index < split ? "first" : "second",
			);
		});
		picks = picks.map((pick) => {
			const keyParts = pick.eventId.split("|");
			return {
				...pick,
				half: halfForPinnacleEvent(
					{
						division: keyParts[0]!,
						season: keyParts[1]!,
						date: keyParts[2]!,
						homeTeam: keyParts[3]!,
						awayTeam: keyParts[4]!,
					} as FootballRow,
					halves,
				),
			};
		});
	}
	return {
		id: `sharp:${family.direction}:pooled`,
		direction: family.direction,
		label: `Pooled top-five — ${family.label}`,
		role: "pooled",
		picks,
		evaluationEvents: directionLeagues.reduce(
			(sum, candidate) => sum + candidate.evaluationEvents,
			0,
		),
	};
}

function main(): void {
	const roundOneBytes = readFileSync(ROUND_ONE_RESULT_PATH);
	const roundTwoBytes = readFileSync(ROUND_TWO_RESULT_PATH);
	if (sha256(roundOneBytes) !== EXPECTED_ROUND_ONE_SHA256) {
		throw new Error("Round-1 result hash changed");
	}
	if (sha256(roundTwoBytes) !== EXPECTED_ROUND_TWO_SHA256) {
		throw new Error("Round-2 result hash changed");
	}
	const roundOne = JSON.parse(roundOneBytes.toString("utf8")) as PriorResult;
	const roundTwo = JSON.parse(roundTwoBytes.toString("utf8")) as PriorResult;
	if (roundOne.candidates.length !== 29 || roundTwo.candidates.length !== 24) {
		throw new Error("Unexpected prior family sizes");
	}

	const rows = readFootballRows();
	const leagueCandidates: Candidate[] = [];
	for (const division of TOP_FIVE_DIVISIONS) {
		for (const family of FAMILIES) {
			leagueCandidates.push(...evaluateDivision(division, rows, family));
		}
	}
	const pooledCandidates = FAMILIES.map((family) =>
		poolFamily(family, leagueCandidates, rows),
	);
	const candidates = [...leagueCandidates, ...pooledCandidates];
	if (candidates.length !== 24) {
		throw new Error(
			`Expected 24 round-3 candidates, found ${candidates.length}`,
		);
	}

	const evaluations = candidates.map(evaluateCandidate);
	const round3Adjusted = holmBonferroniAdjust(
		evaluations.map((candidate) => candidate.bootstrap?.oneSidedPValue ?? 1),
	);
	for (let index = 0; index < evaluations.length; index += 1) {
		evaluations[index]!.round3HolmAdjustedPValue = round3Adjusted[index] ?? 1;
	}

	const priorP = [
		...roundOne.candidates.map(
			(candidate) => candidate.bootstrap?.oneSidedPValue ?? 1,
		),
		...roundTwo.candidates.map(
			(candidate) => candidate.bootstrap?.oneSidedPValue ?? 1,
		),
	];
	const combined = holmBonferroniAdjust([
		...priorP,
		...evaluations.map((candidate) => candidate.bootstrap?.oneSidedPValue ?? 1),
	]);
	const offset = priorP.length;
	for (let index = 0; index < evaluations.length; index += 1) {
		const candidate = evaluations[index]!;
		candidate.combinedHolmAdjustedPValue = combined[offset + index] ?? 1;
		candidate.gate.round3HolmSignificant =
			(candidate.round3HolmAdjustedPValue ?? 1) < FAMILY_WISE_ALPHA;
		candidate.gate.combinedHolmSignificant =
			(candidate.combinedHolmAdjustedPValue ?? 1) < FAMILY_WISE_ALPHA;
		candidate.gate.passed =
			candidate.gate.minimumPicks &&
			candidate.gate.clvLowerBoundPositive &&
			candidate.gate.roiPositive &&
			candidate.gate.bothHalvesNonNegative &&
			candidate.gate.combinedHolmSignificant;
	}

	const passing = evaluations.filter((candidate) => candidate.gate.passed);
	const result = {
		preRegistration: "docs/EXPANSION-3.md",
		generatedAt: new Date().toISOString(),
		taxRate: TAX_RATE,
		bootstrap: {
			resamples: BOOTSTRAP_RESAMPLES,
			seed: BOOTSTRAP_SEED,
			confidence: BOOTSTRAP_CONFIDENCE,
		},
		round3FamilySize: evaluations.length,
		priorFamilySize: priorP.length,
		combinedFamilySize: combined.length,
		familyWiseAlpha: FAMILY_WISE_ALPHA,
		method: "Holm-Bonferroni across all 77 candidates from rounds 1-3",
		priorResultSha256: {
			round1: EXPECTED_ROUND_ONE_SHA256,
			round2: EXPECTED_ROUND_TWO_SHA256,
		},
		candidates: evaluations,
		passingCandidates: passing.map((candidate) => candidate.id),
		verdict:
			passing.length === 0
				? "EXPANSION 3 — NO EDGE — stop this round"
				: "LEAD — requires new independent confirmation",
	};
	writeFileSync(OUTPUT_PATH, `${JSON.stringify(result, null, 2)}\n`);
	console.log(
		JSON.stringify(
			{
				verdict: result.verdict,
				round3FamilySize: result.round3FamilySize,
				combinedFamilySize: result.combinedFamilySize,
				passingCandidates: result.passingCandidates,
				candidates: evaluations.map((candidate) => ({
					id: candidate.id,
					picks: candidate.summary.pickCount,
					roi: candidate.summary.roi,
					meanLogClv: candidate.summary.meanLogClv,
					ciLower: candidate.bootstrap?.lower ?? null,
					pValue: candidate.bootstrap?.oneSidedPValue ?? null,
					round3Holm: candidate.round3HolmAdjustedPValue,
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
