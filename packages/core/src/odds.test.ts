import { describe, expect, test } from "bun:test";

import {
	bookMargin,
	edge,
	expectedValue,
	impliedProbability,
	noVigProbabilities,
} from "./odds";

describe("impliedProbability", () => {
	test("converts decimal odds without rounding internally", () => {
		expect(impliedProbability(2.5)).toBe(1 / 2.5);
		expect(impliedProbability(3)).toBe(1 / 3);
	});

	test("returns null for missing or invalid odds", () => {
		for (const value of [
			undefined,
			null,
			Number.NaN,
			Number.POSITIVE_INFINITY,
			1,
			0.5,
			-2,
		]) {
			expect(impliedProbability(value)).toBeNull();
		}
	});
});

describe("bookMargin", () => {
	test("handles a three-way market", () => {
		expect(bookMargin([1.5, 4, 7])).toBeCloseTo(
			1 / 1.5 + 1 / 4 + 1 / 7 - 1,
			12,
		);
	});

	test("handles a two-way market and a fair three-way book", () => {
		expect(bookMargin([1.9, 1.9])).toBeCloseTo(2 / 1.9 - 1, 12);
		expect(bookMargin([3, 3, 3])).toBeCloseTo(0, 12);
	});

	test("returns null for an incomplete or invalid market", () => {
		expect(bookMargin([])).toBeNull();
		expect(bookMargin([1.9, null, 3.5])).toBeNull();
		expect(bookMargin([1.9, 1, 3.5])).toBeNull();
	});
});

describe("noVigProbabilities", () => {
	test("normalises a three-way market to one", () => {
		const fair = noVigProbabilities([1.5, 4, 7]);
		expect(fair).not.toBeNull();
		if (fair === null) {
			return;
		}
		expect(fair.reduce((sum, probability) => sum + probability, 0)).toBeCloseTo(
			1,
			12,
		);
		expect(fair[0]).toBeCloseTo(1 / 1.5 / (1 / 1.5 + 1 / 4 + 1 / 7), 12);
	});

	test("supports two-way markets", () => {
		expect(noVigProbabilities([1.9, 1.9])).toEqual([0.5, 0.5]);
	});

	test("returns null when the market is missing or invalid", () => {
		expect(noVigProbabilities([])).toBeNull();
		expect(noVigProbabilities([1.9, undefined])).toBeNull();
		expect(noVigProbabilities([1.9, 0])).toBeNull();
	});
});

describe("edge", () => {
	test("returns probability points", () => {
		expect(edge(0.55, 0.5)).toBeCloseTo(0.05, 12);
		expect(edge(0.5, 0.55)).toBeCloseTo(-0.05, 12);
	});

	test("rejects probabilities outside zero to one", () => {
		expect(edge(1.1, 0.5)).toBeNull();
		expect(edge(0.5, -0.01)).toBeNull();
		expect(edge(Number.NaN, 0.5)).toBeNull();
	});
});

describe("expectedValue", () => {
	test("is zero at a fair price without tax", () => {
		expect(expectedValue(0.5, 2)).toBeCloseTo(0, 12);
	});

	test("applies tax only to the profit portion", () => {
		expect(expectedValue(0.6, 2.5, 0.05)).toBeCloseTo(
			0.6 * (1 + 1.5 * 0.95) - 1,
			12,
		);
		expect(expectedValue(0.5, 2, 0.05)).toBeCloseTo(-0.025, 12);
	});

	test("handles boundary probabilities and full tax", () => {
		expect(expectedValue(0, 2)).toBeCloseTo(-1, 12);
		expect(expectedValue(1, 2)).toBeCloseTo(1, 12);
		expect(expectedValue(0.5, 2, 1)).toBeCloseTo(-0.5, 12);
	});

	test("returns null for invalid probability, odds or tax", () => {
		expect(expectedValue(1.1, 2)).toBeNull();
		expect(expectedValue(0.5, 1)).toBeNull();
		expect(expectedValue(0.5, 2, -0.01)).toBeNull();
		expect(expectedValue(0.5, 2, 1.01)).toBeNull();
		expect(expectedValue(Number.NaN, 2)).toBeNull();
	});
});
