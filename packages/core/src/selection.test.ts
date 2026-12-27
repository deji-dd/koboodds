import { describe, expect, test } from "bun:test";

import { selectMaximumEdgePick } from "./selection";

describe("selectMaximumEdgePick", () => {
	test("selects the largest positive edge outcome", () => {
		const pick = selectMaximumEdgePick(
			{ home: 0.5, draw: 0.25, away: 0.25 },
			{ home: 0.45, draw: 0.3, away: 0.25 },
		);
		expect(pick?.selection).toBe("home");
		expect(pick?.edge).toBeCloseTo(0.05, 12);
	});

	test("returns null when no edge is positive", () => {
		expect(
			selectMaximumEdgePick(
				{ home: 0.45, draw: 0.3, away: 0.25 },
				{ home: 0.45, draw: 0.3, away: 0.25 },
			),
		).toBeNull();
	});

	test("breaks ties by model probability then outcome order", () => {
		expect(
			selectMaximumEdgePick(
				{ home: 0.45, draw: 0.3, away: 0.25 },
				{ home: 0.4, draw: 0.25, away: 0.35 },
			)?.selection,
		).toBe("home");
		expect(
			selectMaximumEdgePick(
				{ home: 0.35, draw: 0.35, away: 0.3 },
				{ home: 0.3, draw: 0.3, away: 0.4 },
			)?.selection,
		).toBe("home");
	});

	test("rejects non-finite probabilities", () => {
		expect(
			selectMaximumEdgePick(
				{ home: Number.NaN, draw: 0.3, away: 0.25 },
				{ home: 0.4, draw: 0.3, away: 0.3 },
			),
		).toBeNull();
	});
});
