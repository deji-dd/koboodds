import { describe, expect, test } from "bun:test";

import {
	DIXON_COLES_RHO_GRID,
	dixonColesOutcomeProbabilities,
	dixonColesTau,
	fitDixonColesRho,
} from "./dixon-coles";
import { fitPoissonModel, poissonOutcomeProbabilities } from "./poisson";

const matches = [
	{ homeTeam: "A", awayTeam: "B", homeGoals: 2, awayGoals: 0 },
	{ homeTeam: "B", awayTeam: "C", homeGoals: 1, awayGoals: 1 },
	{ homeTeam: "C", awayTeam: "A", homeGoals: 0, awayGoals: 1 },
	{ homeTeam: "A", awayTeam: "C", homeGoals: 1, awayGoals: 0 },
	{ homeTeam: "B", awayTeam: "A", homeGoals: 0, awayGoals: 0 },
	{ homeTeam: "C", awayTeam: "B", homeGoals: 2, awayGoals: 1 },
];

describe("Dixon–Coles low-score adjustment", () => {
	test("rho = 0 reproduces the independent-Poisson 1X2 probabilities", () => {
		const model = fitPoissonModel(matches);
		const poisson = poissonOutcomeProbabilities(model, "A", "B");
		const dixonColes = dixonColesOutcomeProbabilities(model, "A", "B", 0);
		expect(dixonColes).not.toBeNull();
		expect(dixonColes?.home).toBeCloseTo(poisson.home, 12);
		expect(dixonColes?.draw).toBeCloseTo(poisson.draw, 12);
		expect(dixonColes?.away).toBeCloseTo(poisson.away, 12);
	});

	test("uses the standard four low-score cells and sums to one", () => {
		expect(dixonColesTau(0, 0, 2, 1, -0.05)).toBeCloseTo(1.1, 12);
		expect(dixonColesTau(0, 1, 2, 1, -0.05)).toBeCloseTo(0.9, 12);
		expect(dixonColesTau(1, 0, 2, 1, -0.05)).toBeCloseTo(0.95, 12);
		expect(dixonColesTau(1, 1, 2, 1, -0.05)).toBeCloseTo(1.05, 12);
		expect(dixonColesTau(2, 2, 2, 1, -0.05)).toBe(1);

		const model = fitPoissonModel(matches);
		const result = dixonColesOutcomeProbabilities(model, "A", "B", -0.05);
		expect(result).not.toBeNull();
		expect(
			(result?.home ?? 0) + (result?.draw ?? 0) + (result?.away ?? 0),
		).toBeCloseTo(1, 12);
	});

	test("rejects non-positive tau values and returns a grid rho", () => {
		expect(dixonColesTau(0, 1, 20, 1, -0.2)).toBeLessThan(0);
		const model = fitPoissonModel(matches);
		expect(dixonColesOutcomeProbabilities(model, "A", "B", -5)).toBeNull();
		const rho = fitDixonColesRho(matches, model);
		expect(DIXON_COLES_RHO_GRID).toContain(rho);
	});
});
