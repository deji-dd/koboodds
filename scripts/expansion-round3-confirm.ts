import { readFileSync, writeFileSync } from "node:fs";

import {
	bootstrapMeanInference,
	DEFAULT_PAPER_BANKROLL_UNITS,
	logClv,
	meanImpliedProbabilityClv,
	meanLogClv,
	noVigProbabilities,
	type OneX2Outcome,
	paperProfitUnits,
} from "@koboodds/core";

const DATA_PATH = "research/data/all-euro-matches-2026-2027.jsonl";
const OUTPUT_PATH = "research/data/expansion3-confirm-result.json";
const BOOTSTRAP_RESAMPLES = 10_000;
const BOOTSTRAP_SEED = 20261230;
const BOOTSTRAP_CONFIDENCE = 0.95;
const TAX_RATE = 0;
const TOP_FIVE = ["E0", "SP1", "I1", "D1", "F1"];

interface Row {
	season: string;
	division: string;
	date: string;
	time: string;
	homeTeam: string;
	awayTeam: string;
	homeGoals: number | null;
	awayGoals: number | null;
	outcome: OneX2Outcome | null;
	exchange: number[] | null;
	closingExchange: number[] | null;
	best: number[] | null;
	closingBest: number[] | null;
}

interface Pick {
	eventId: string;
	half: string;
	selection: OneX2Outcome;
	oddsTaken: number;
	oddsClose: number;
	won: boolean;
	edge: number;
}

interface Candidate {
	id: string;
	label: string;
	eligibleRows: number;
	picks: Pick[];
}

function readRows(): Row[] {
	return readFileSync(DATA_PATH, "utf8")
		.split("\n")
		.filter((line) => line.trim().length > 0)
		.map((line) => JSON.parse(line) as Row);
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

function eligible(row: Row): boolean {
	return (
		row.outcome !== null &&
		row.homeGoals !== null &&
		row.awayGoals !== null &&
		validPair(row.exchange, row.closingExchange) &&
		validPair(row.best, row.closingBest)
	);
}

function sortKey(row: Row): string {
	return [row.date, row.time, row.division, row.homeTeam, row.awayTeam].join(
		"|",
	);
}

interface Selected extends Pick {
	sortKey: string;
	division: string;
	date: string;
}

function selectForRows(rows: readonly Row[]): Selected[] {
	const selected: Selected[] = [];
	for (const row of rows) {
		if (!eligible(row)) {
			continue;
		}
		const q = noVigProbabilities(row.exchange!);
		if (q === null || q.length !== 3) {
			throw new Error(`Invalid exchange market ${row.division} ${row.date}`);
		}
		let bestIndex = 0;
		let bestEv = Number.NEGATIVE_INFINITY;
		let bestQ = Number.NEGATIVE_INFINITY;
		for (let index = 0; index < 3; index += 1) {
			const ev = (q[index] ?? 0) * (row.best![index] ?? 0);
			if (ev > bestEv || (ev === bestEv && (q[index] ?? 0) > bestQ)) {
				bestIndex = index;
				bestEv = ev;
				bestQ = q[index] ?? 0;
			}
		}
		if (!(bestEv > 1)) {
			continue;
		}
		const selection = (["home", "draw", "away"] as const)[bestIndex]!;
		selected.push({
			sortKey: sortKey(row),
			division: row.division,
			date: row.date,
			eventId: `${row.division}|${row.season}|${row.date}|${row.homeTeam}|${row.awayTeam}`,
			half: "",
			selection,
			oddsTaken: row.best![bestIndex]!,
			oddsClose: row.closingBest![bestIndex]!,
			won: row.outcome === selection,
			edge: bestEv - 1,
		});
	}
	selected.sort((left, right) => left.sortKey.localeCompare(right.sortKey));
	const split = Math.floor(selected.length / 2);
	return selected.map((pick, index) => ({
		...pick,
		half: index < split ? "first" : "second",
	}));
}

function summary(picks: readonly Pick[]) {
	const profits = picks.map((pick) => {
		const profit = paperProfitUnits({
			stakeUnits: 1,
			decimalOdds: pick.oddsTaken,
			won: pick.won,
			withholdingTaxRate: TAX_RATE,
		});
		if (profit === null) {
			throw new Error(`Cannot settle ${pick.eventId}`);
		}
		return profit;
	});
	const totalProfitUnits = profits.reduce((sum, value) => sum + value, 0);
	const halfRois: Record<string, number | null> = {};
	for (const half of ["first", "second"]) {
		const halfPicks = picks.filter((pick) => pick.half === half);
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
	const values = picks.map((pick) =>
		logClv({ oddsTaken: pick.oddsTaken, oddsClose: pick.oddsClose }),
	);
	if (values.some((value) => value === null)) {
		throw new Error("Invalid CLV value");
	}
	const inference =
		values.length === 0
			? null
			: bootstrapMeanInference(values as number[], {
					resamples: BOOTSTRAP_RESAMPLES,
					confidence: BOOTSTRAP_CONFIDENCE,
					seed: BOOTSTRAP_SEED,
				});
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
		bootstrap: inference,
	};
}

function candidate(id: string, label: string, rows: readonly Row[]): Candidate {
	const usable = rows.filter(eligible);
	return {
		id,
		label,
		eligibleRows: usable.length,
		picks: selectForRows(rows),
	};
}

function main(): void {
	const rows = readRows();
	const topFiveRows = rows.filter((row) => TOP_FIVE.includes(row.division));
	const topFive = candidate(
		"sharp:exchange-best:top-five:2026-27",
		"Top-five pooled — exchange fair, best listed price (2026/27)",
		topFiveRows,
	);
	const allDivisions = candidate(
		"sharp:exchange-best:all-divisions:2026-27",
		"All-division pooled — exchange fair, best listed price (2026/27)",
		rows,
	);
	const epl = candidate(
		"sharp:exchange-best:E0:2026-27",
		"EPL — exchange fair, best listed price (2026/27 exact candidate)",
		rows.filter((row) => row.division === "E0"),
	);

	const primarySummary = summary(allDivisions.picks);
	const primaryPass =
		primarySummary.pickCount >= 100 &&
		primarySummary.bootstrap !== null &&
		primarySummary.bootstrap.lower > 0 &&
		primarySummary.roi !== null &&
		primarySummary.roi > 0 &&
		["first", "second"].every(
			(half) =>
				(primarySummary.halfRois[half] ?? Number.NEGATIVE_INFINITY) >= 0,
		) === true;

	const result = {
		preRegistration: "docs/EXPANSION-3-CONFIRM.md",
		generatedAt: new Date().toISOString(),
		taxRate: TAX_RATE,
		bootstrap: {
			resamples: BOOTSTRAP_RESAMPLES,
			seed: BOOTSTRAP_SEED,
			confidence: BOOTSTRAP_CONFIDENCE,
		},
		primary: {
			...allDivisions,
			summary: primarySummary,
			pass: primaryPass,
		},
		secondary: [
			{ ...epl, summary: summary(epl.picks) },
			{ ...topFive, summary: summary(topFive.picks) },
		],
		verdict: primaryPass
			? "CONFIRMED LEAD — paper-only; no Phase 3 or real money"
			: "NOT CONFIRMED — no edge",
	};
	writeFileSync(OUTPUT_PATH, `${JSON.stringify(result, null, 2)}\n`);
	console.log(
		JSON.stringify(
			{
				verdict: result.verdict,
				primary: {
					id: allDivisions.id,
					eligible: allDivisions.eligibleRows,
					summary: primarySummary,
					pass: primaryPass,
				},
				secondary: result.secondary.map((item) => ({
					id: item.id,
					eligible: item.eligibleRows,
					summary: item.summary,
				})),
			},
			null,
			2,
		),
	);
}

main();
