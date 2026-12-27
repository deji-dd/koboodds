import { readFileSync, writeFileSync } from "node:fs";

import {
	bootstrapMeanInference,
	holmBonferroniAdjust,
	logClv,
	meanImpliedProbabilityClv,
	meanLogClv,
	noVigProbabilities,
	paperProfitUnits,
} from "@koboodds/core";

const INPUT_PATH = "research/data/racing-screen-input.json";
const OUTPUT_PATH = "research/data/expansion4-racing-result.json";
const PRIOR_RESULT_PATHS = [
	"research/data/expansion-screen-result.json",
	"research/data/expansion2-screen-result.json",
	"research/data/expansion3-screen-result.json",
] as const;

const BOOTSTRAP_RESAMPLES = 10_000;
const BOOTSTRAP_SEED = 20261231;
const BOOTSTRAP_CONFIDENCE = 0.95;
const FAMILY_WISE_ALPHA = 0.05;
const TAX_RATE = 0;
const HALVES = ["2026-09", "2026-10"] as const;
type Category = "horse" | "harness";
type CandidateKey = "horse" | "harness" | "all-horse";

interface Runner {
	runnerKey: string;
	runnerName: string;
	consensusOpenPrice: number;
	bestOpenPrice: number;
	bestOpenBookmaker: string;
	bestClosePrice: number;
	won: boolean;
	baselineBookmakers: number;
}

interface Race {
	month: (typeof HALVES)[number];
	category: Category;
	raceId: string;
	startTime: string;
	runners: Runner[];
}

interface PickRecord {
	candidateId: string;
	raceId: string;
	month: string;
	runnerKey: string;
	runnerName: string;
	oddsTaken: number;
	oddsClose: number;
	won: boolean;
	fairProbability: number;
	edge: number;
}

interface Candidate {
	id: string;
	key: CandidateKey;
	label: string;
	picks: PickRecord[];
	races: number;
}

interface Summary {
	pickCount: number;
	wins: number;
	hitRate: number;
	totalProfitUnits: number;
	roi: number | null;
	meanLogClv: number | null;
	meanImpliedProbabilityDifference: number | null;
	halfRois: Record<string, number | null>;
}

interface EvaluatedCandidate extends Candidate {
	summary: Summary;
	bootstrap: {
		mean: number;
		lower: number;
		upper: number;
		resamples: number;
		oneSidedPValue: number;
	} | null;
	racingHolmAdjustedPValue: number | null;
	combinedHolmAdjustedPValue: number | null;
	gate: {
		minimumPicks: boolean;
		clvLowerBoundPositive: boolean;
		roiPositive: boolean;
		bothHalvesNonNegative: boolean;
		racingHolmSignificant: boolean;
		combinedHolmSignificant: boolean;
		passed: boolean;
	};
}

interface PriorResult {
	candidates: Array<{ bootstrap: { oneSidedPValue: number } | null }>;
}

function readRaces(): Race[] {
	return JSON.parse(readFileSync(INPUT_PATH, "utf8")) as Race[];
}

function readPriorPValues(): number[] {
	const values: number[] = [];
	for (const path of PRIOR_RESULT_PATHS) {
		const result = JSON.parse(readFileSync(path, "utf8")) as PriorResult;
		for (const candidate of result.candidates) {
			values.push(candidate.bootstrap?.oneSidedPValue ?? 1);
		}
	}
	if (values.length !== 77) {
		throw new Error(`Expected 77 prior p-values, found ${values.length}`);
	}
	return values;
}

function selectRace(race: Race, candidateId: string): PickRecord | null {
	const fair = noVigProbabilities(
		race.runners.map((runner) => runner.consensusOpenPrice),
	);
	if (fair === null || fair.length !== race.runners.length) {
		throw new Error(`Invalid consensus fair field in ${race.raceId}`);
	}
	let bestIndex = -1;
	let bestExpectedValue = Number.NEGATIVE_INFINITY;
	let bestFairProbability = Number.NEGATIVE_INFINITY;
	for (let index = 0; index < race.runners.length; index += 1) {
		const runner = race.runners[index]!;
		const expectedValue = fair[index]! * runner.bestOpenPrice;
		if (
			expectedValue > bestExpectedValue ||
			(expectedValue === bestExpectedValue &&
				(fair[index]! > bestFairProbability ||
					(fair[index]! === bestFairProbability &&
						runner.runnerKey < race.runners[bestIndex]!.runnerKey)))
		) {
			bestIndex = index;
			bestExpectedValue = expectedValue;
			bestFairProbability = fair[index]!;
		}
	}
	if (bestIndex < 0 || bestExpectedValue <= 1) {
		return null;
	}
	const winner = race.runners[bestIndex]!;
	return {
		candidateId,
		raceId: race.raceId,
		month: race.month,
		runnerKey: winner.runnerKey,
		runnerName: winner.runnerName,
		oddsTaken: winner.bestOpenPrice,
		oddsClose: winner.bestClosePrice,
		won: winner.won,
		fairProbability: fair[bestIndex]!,
		edge: bestExpectedValue - 1,
	};
}

function buildCandidate(
	key: CandidateKey,
	label: string,
	races: readonly Race[],
): Candidate {
	const selected = races
		.filter((race) => key === "all-horse" || race.category === key)
		.map((race) => selectRace(race, `racing:${key}`))
		.filter((pick): pick is PickRecord => pick !== null);
	const eligibleRaces =
		key === "all-horse"
			? races.length
			: races.filter((race) => race.category === key).length;
	return {
		id: `racing:${key}`,
		key,
		label,
		picks: selected,
		races: eligibleRaces,
	};
}

function summarize(picks: readonly PickRecord[]): Summary {
	const profits = picks.map((pick) => {
		const value = paperProfitUnits({
			stakeUnits: 1,
			decimalOdds: pick.oddsTaken,
			won: pick.won,
			withholdingTaxRate: TAX_RATE,
		});
		if (value === null) {
			throw new Error(`Cannot settle ${pick.raceId}`);
		}
		return value;
	});
	const totalProfitUnits = profits.reduce((sum, value) => sum + value, 0);
	const halfRois: Record<string, number | null> = {};
	for (const half of HALVES) {
		const halfPicks = picks.filter((pick) => pick.month === half);
		const profit = halfPicks.reduce(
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
		halfRois[half] = halfPicks.length === 0 ? null : profit / halfPicks.length;
	}
	return {
		pickCount: picks.length,
		wins: picks.filter((pick) => pick.won).length,
		hitRate:
			picks.length === 0
				? 0
				: picks.filter((pick) => pick.won).length / picks.length,
		totalProfitUnits,
		roi: picks.length === 0 ? null : totalProfitUnits / picks.length,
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

function evaluate(candidate: Candidate): EvaluatedCandidate {
	const summary = summarize(candidate.picks);
	const values = candidate.picks.map((pick) =>
		logClv({ oddsTaken: pick.oddsTaken, oddsClose: pick.oddsClose }),
	);
	if (values.some((value) => value === null)) {
		throw new Error(`Invalid CLV in ${candidate.id}`);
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
		racingHolmAdjustedPValue: null,
		combinedHolmAdjustedPValue: null,
		gate: {
			minimumPicks: summary.pickCount >= 100,
			clvLowerBoundPositive: bootstrap !== null && bootstrap.lower > 0,
			roiPositive: summary.roi !== null && summary.roi > 0,
			bothHalvesNonNegative: HALVES.every(
				(half) => (summary.halfRois[half] ?? Number.NEGATIVE_INFINITY) >= 0,
			),
			racingHolmSignificant: false,
			combinedHolmSignificant: false,
			passed: false,
		},
	};
}

function main(): void {
	const races = readRaces();
	const candidates = [
		buildCandidate(
			"horse",
			"Thoroughbred racing — consensus fair, best opening price",
			races,
		),
		buildCandidate(
			"harness",
			"Harness racing — consensus fair, best opening price",
			races,
		),
		buildCandidate(
			"all-horse",
			"All horse racing (thoroughbred + harness) — consensus fair, best opening price",
			races,
		),
	];
	const evaluations = candidates.map(evaluate);
	const racingAdjusted = holmBonferroniAdjust(
		evaluations.map((candidate) => candidate.bootstrap?.oneSidedPValue ?? 1),
	);
	for (let index = 0; index < evaluations.length; index += 1) {
		evaluations[index]!.racingHolmAdjustedPValue = racingAdjusted[index] ?? 1;
	}
	const priorPValues = readPriorPValues();
	const combined = holmBonferroniAdjust([
		...priorPValues,
		...evaluations.map((candidate) => candidate.bootstrap?.oneSidedPValue ?? 1),
	]);
	for (let index = 0; index < evaluations.length; index += 1) {
		const candidate = evaluations[index]!;
		candidate.combinedHolmAdjustedPValue = combined[77 + index] ?? 1;
		candidate.gate.racingHolmSignificant =
			(candidate.racingHolmAdjustedPValue ?? 1) < FAMILY_WISE_ALPHA;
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
		preRegistration: "docs/EXPANSION-4.md",
		generatedAt: new Date().toISOString(),
		taxRate: TAX_RATE,
		bootstrap: {
			resamples: BOOTSTRAP_RESAMPLES,
			seed: BOOTSTRAP_SEED,
			confidence: BOOTSTRAP_CONFIDENCE,
		},
		round4FamilySize: evaluations.length,
		priorFamilySize: priorPValues.length,
		combinedFamilySize: combined.length,
		familyWiseAlpha: FAMILY_WISE_ALPHA,
		method: "Holm-Bonferroni across all 80 candidates from rounds 1-4",
		candidates: evaluations,
		passingCandidates: passing.map((candidate) => candidate.id),
		verdict:
			passing.length === 0
				? "EXPANSION 4 — NO EDGE — stop this round"
				: "LEAD — needs an untouched confirmation sample",
	};
	writeFileSync(OUTPUT_PATH, `${JSON.stringify(result, null, 2)}\n`);
	console.log(
		JSON.stringify(
			{
				verdict: result.verdict,
				candidates: evaluations.map((candidate) => ({
					id: candidate.id,
					races: candidate.races,
					picks: candidate.summary.pickCount,
					roi: candidate.summary.roi,
					hitRate: candidate.summary.hitRate,
					meanLogClv: candidate.summary.meanLogClv,
					ciLower: candidate.bootstrap?.lower ?? null,
					pValue: candidate.bootstrap?.oneSidedPValue ?? null,
					racingHolm: candidate.racingHolmAdjustedPValue,
					combinedHolm: candidate.combinedHolmAdjustedPValue,
					halfRois: candidate.summary.halfRois,
					gate: candidate.gate,
				})),
			},
			null,
			2,
		),
	);
}

main();
