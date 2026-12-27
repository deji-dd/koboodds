import { describe, expect, test } from "bun:test";

import {
	impliedProbabilityClv,
	logClv,
	meanImpliedProbabilityClv,
	meanLogClv,
} from "./clv";

describe("logClv", () => {
	test("is positive when the taken price beats the close", () => {
		expect(logClv({ oddsTaken: 2.2, oddsClose: 2 })).toBeCloseTo(
			Math.log(1.1),
			12,
		);
	});

	test("is zero at the closing price and negative at a worse price", () => {
		expect(logClv({ oddsTaken: 2, oddsClose: 2 })).toBe(0);
		expect(logClv({ oddsTaken: 1.8, oddsClose: 2 })).toBeLessThan(0);
	});

	test("returns null for missing or invalid prices", () => {
		expect(logClv({ oddsTaken: null, oddsClose: 2 })).toBeNull();
		expect(logClv({ oddsTaken: 2, oddsClose: undefined })).toBeNull();
		expect(logClv({ oddsTaken: 1, oddsClose: 2 })).toBeNull();
	});
});

describe("impliedProbabilityClv", () => {
	test("signs probability points so a better taken price is positive", () => {
		expect(impliedProbabilityClv({ oddsTaken: 2.2, oddsClose: 2 })).toBeCloseTo(
			0.5 - 1 / 2.2,
			12,
		);
		expect(
			impliedProbabilityClv({ oddsTaken: 1.8, oddsClose: 2 }),
		).toBeLessThan(0);
	});

	test("returns null for missing or invalid prices", () => {
		expect(impliedProbabilityClv({ oddsTaken: 2, oddsClose: 0 })).toBeNull();
		expect(
			impliedProbabilityClv({ oddsTaken: undefined, oddsClose: 2 }),
		).toBeNull();
	});
});

describe("mean CLV", () => {
	test("averages log ratios and implied-probability differences", () => {
		const observations = [
			{ oddsTaken: 2.2, oddsClose: 2 },
			{ oddsTaken: 1.9, oddsClose: 2 },
		];
		expect(meanLogClv(observations)).toBeCloseTo(
			(Math.log(1.1) + Math.log(0.95)) / 2,
			12,
		);
		expect(meanImpliedProbabilityClv(observations)).toBeCloseTo(
			(0.5 - 1 / 2.2 + (0.5 - 1 / 1.9)) / 2,
			12,
		);
	});

	test("returns null for empty or incomplete observations", () => {
		expect(meanLogClv([])).toBeNull();
		expect(meanImpliedProbabilityClv([])).toBeNull();
		expect(
			meanLogClv([
				{ oddsTaken: 2.2, oddsClose: 2 },
				{ oddsTaken: 2, oddsClose: null },
			]),
		).toBeNull();
		expect(
			meanImpliedProbabilityClv([
				{ oddsTaken: 2.2, oddsClose: 2 },
				{ oddsTaken: 1, oddsClose: 2 },
			]),
		).toBeNull();
	});
});
