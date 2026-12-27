import { describe, expect, test } from "bun:test";

import {
	bootstrapMeanConfidenceInterval,
	bootstrapMeanInference,
	holmBonferroniAdjust,
} from "./stats";

describe("bootstrapMeanConfidenceInterval", () => {
	test("is deterministic for a fixed seed", () => {
		const values = [0.1, -0.2, 0.3, 0.05, -0.01];
		const first = bootstrapMeanConfidenceInterval(values, {
			resamples: 500,
			seed: 7,
		});
		const second = bootstrapMeanConfidenceInterval(values, {
			resamples: 500,
			seed: 7,
		});
		expect(first).toEqual(second);
		expect(first?.lower).toBeLessThanOrEqual(first?.mean ?? 0);
		expect(first?.upper).toBeGreaterThanOrEqual(first?.mean ?? 0);
	});

	test("returns the same interval for constant values", () => {
		const result = bootstrapMeanConfidenceInterval([0.25, 0.25, 0.25], {
			resamples: 100,
		});
		expect(result?.mean).toBe(0.25);
		expect(result?.lower).toBeCloseTo(0.25, 12);
		expect(result?.upper).toBeCloseTo(0.25, 12);
	});

	test("returns null for an empty sample", () => {
		expect(bootstrapMeanConfidenceInterval([])).toBeNull();
	});

	test("rejects invalid options and non-finite values", () => {
		expect(() =>
			bootstrapMeanConfidenceInterval([1], { resamples: 0 }),
		).toThrow("Bootstrap resamples must be a positive integer");
		expect(() => bootstrapMeanConfidenceInterval([Number.NaN])).toThrow(
			"Bootstrap values must be finite numbers",
		);
	});
});

describe("bootstrapMeanInference", () => {
	test("reports a one-sided p-value alongside the interval", () => {
		const result = bootstrapMeanInference([0.1, 0.05, 0.08, 0.02, 0.11], {
			resamples: 1000,
			seed: 7,
		});
		expect(result).not.toBeNull();
		expect(result?.oneSidedPValue).toBeGreaterThan(0);
		expect(result?.oneSidedPValue).toBeLessThan(0.05);
		expect(result?.lower).toBeGreaterThan(0);
	});

	test("gives p = 1 for a clearly negative mean and never returns zero", () => {
		const negative = bootstrapMeanInference([-0.1, -0.2, -0.05], {
			resamples: 200,
			seed: 3,
		});
		expect(negative?.oneSidedPValue).toBe(1);

		const positive = bootstrapMeanInference([0.1, 0.2, 0.05], {
			resamples: 200,
			seed: 3,
		});
		expect(positive?.oneSidedPValue).toBeCloseTo(1 / 201, 12);
	});

	test("returns null for an empty sample", () => {
		expect(bootstrapMeanInference([])).toBeNull();
	});
});

describe("holmBonferroniAdjust", () => {
	test("steps down in sorted p-value order and preserves input order", () => {
		expect(holmBonferroniAdjust([0.001, 0.04, 0.03, 0.2])).toEqual([
			0.004, 0.09, 0.09, 0.2,
		]);
	});

	test("caps adjusted values at one", () => {
		expect(holmBonferroniAdjust([0.5, 0.9])).toEqual([1, 1]);
	});

	test("returns an empty list and rejects invalid p-values", () => {
		expect(holmBonferroniAdjust([])).toEqual([]);
		expect(() => holmBonferroniAdjust([1.1])).toThrow(
			"Holm p-values must be finite and between zero and one",
		);
	});
});
