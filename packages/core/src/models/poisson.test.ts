import { describe, expect, test } from "bun:test";

import {
	fitPoissonModel,
	poissonOutcomeProbabilities,
	poissonOverUnderProbabilities,
	type PoissonTrainingMatch,
} from "./poisson";

function roundRobin(repetitions: number): PoissonTrainingMatch[] {
	const matches: PoissonTrainingMatch[] = [];
	const teams = ["Strong", "Middle", "Weak"];
	const strength = new Map([
		["Strong", 2],
		["Middle", 1],
		["Weak", 0],
	]);
	for (let repetition = 0; repetition < repetitions; repetition += 1) {
		for (let first = 0; first < teams.length; first += 1) {
			for (let second = 0; second < teams.length; second += 1) {
				if (first === second) {
					continue;
				}
				const homeTeam = teams[first]!;
				const awayTeam = teams[second]!;
				const homeGoals = (strength.get(homeTeam) ?? 0) + 1;
				const awayGoals = strength.get(awayTeam) ?? 0;
				matches.push({ homeTeam, awayTeam, homeGoals, awayGoals });
			}
		}
	}
	return matches;
}

describe("Poisson team-strength model", () => {
	test("fits and returns ordered, normalised outcome probabilities", () => {
		const model = fitPoissonModel(roundRobin(10));
		expect(model.iterations).toBeLessThanOrEqual(100);
		expect(model.homeAdvantage).toBeGreaterThan(0);

		const strongHome = poissonOutcomeProbabilities(model, "Strong", "Weak");
		const weakHome = poissonOutcomeProbabilities(model, "Weak", "Strong");
		expect(strongHome.home).toBeGreaterThan(0.5);
		expect(strongHome.home).toBeGreaterThan(strongHome.draw);
		expect(weakHome.away).toBeGreaterThan(weakHome.home);
		expect(strongHome.home + strongHome.draw + strongHome.away).toBeCloseTo(
			1,
			12,
		);
	});

	test("gives an unknown team the zero-strength prior", () => {
		const model = fitPoissonModel(roundRobin(10));
		const unknown = poissonOutcomeProbabilities(
			model,
			"Newly Promoted",
			"Middle",
		);
		expect(Number.isFinite(unknown.home)).toBe(true);
		expect(unknown.home + unknown.draw + unknown.away).toBeCloseTo(1, 12);
	});

	test("rejects empty or invalid training data", () => {
		expect(() => fitPoissonModel([])).toThrow(
			"Cannot fit a Poisson model without training matches",
		);
		expect(() =>
			fitPoissonModel([
				{
					homeTeam: "A",
					awayTeam: "B",
					homeGoals: -1,
					awayGoals: 0,
				},
			]),
		).toThrow("Poisson goals must be non-negative integers");
	});

	test("accepts positive likelihood weights and defaults omitted weights to one", () => {
		const base = fitPoissonModel(roundRobin(10));
		const unitWeighted = fitPoissonModel(
			roundRobin(10).map((match) => ({ ...match, weight: 1 })),
		);
		expect(unitWeighted.attack).toEqual(base.attack);
		expect(unitWeighted.defence).toEqual(base.defence);

		const weighted = fitPoissonModel(
			roundRobin(10).map((match, index) => ({
				...match,
				weight: index % 2 === 0 ? 1 : 0.5,
			})),
		);
		expect(weighted.iterations).toBeLessThanOrEqual(100);
		expect(Number.isFinite(weighted.homeAdvantage)).toBe(true);
		expect(() =>
			fitPoissonModel([{ ...roundRobin(1)[0]!, weight: 0 }]),
		).toThrow("Poisson match weight must be positive and finite");
	});

	test("prices over/under 2.5 from the same goals grid", () => {
		const model = fitPoissonModel(roundRobin(10));
		const probabilities = poissonOverUnderProbabilities(
			model,
			"Strong",
			"Weak",
		);
		expect(probabilities.over + probabilities.under).toBeCloseTo(1, 12);
		expect(probabilities.over).toBeGreaterThan(0.5);
		const lowerLine = poissonOverUnderProbabilities(
			model,
			"Strong",
			"Weak",
			1.5,
		);
		expect(lowerLine.over).toBeGreaterThan(probabilities.over);
	});
});
