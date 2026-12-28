import { describe, expect, test } from "bun:test";

import {
	formatAlertDigest,
	formatHistory,
	formatShortlistChangeDigest,
	formatStatus,
} from "./format";
import {
	alertIdFor,
	emptyForwardState,
	recordAlerts,
	selectShortlistChanges,
} from "./ledger";
import type { ValueAlert } from "./value-alert";

const alert: ValueAlert = {
	eventId: "evt-1",
	commenceTime: "2026-12-29T19:30:00Z",
	homeTeam: "Home FC",
	awayTeam: "Away FC",
	selection: "home",
	selectionLabel: "Home FC to win",
	marketFavouriteLabel: "Home FC",
	marketFavouriteProbability: 0.5,
	fairProbability: 0.5,
	minimumOdds: 2,
	bestPrice: 2.1,
	bookmakerKey: "book-a",
	bookmakerTitle: "Book A",
	expectedValue: 0.05,
};

describe("forward ledger", () => {
	test("records only the first qualifying selection per match", () => {
		const state = emptyForwardState();
		const next = recordAlerts(state, [alert], "2026-12-27T20:00:00Z");
		expect(next.alerts[0]?.alertId).toBe(alertIdFor(alert));
		const changed = recordAlerts(
			next,
			[{ ...alert, selection: "away" }],
			"2026-12-28T20:00:00Z",
		);
		expect(changed.alerts).toHaveLength(1);
		expect(changed.alerts[0]?.selection).toBe("home");
	});

	test("treats a match with no previous shortlist entry as new", () => {
		expect(selectShortlistChanges(emptyForwardState(), [alert])).toEqual([
			{ alert, kind: "new", previousSelectionLabel: null },
		]);
	});

	test("does not re-alert while the same selection stays on the shortlist", () => {
		const state = {
			...emptyForwardState(),
			lastCheck: {
				checkedAt: "2026-12-27T20:00:00Z",
				eligibleMatches: 20,
				qualifiers: [alert],
			},
		};
		const higher = { ...alert, expectedValue: 0.12, bestPrice: 2.2 };
		expect(selectShortlistChanges(state, [higher])).toEqual([]);
	});

	test("alerts when the value selection changes", () => {
		const state = {
			...emptyForwardState(),
			lastCheck: {
				checkedAt: "2026-12-27T20:00:00Z",
				eligibleMatches: 20,
				qualifiers: [alert],
			},
		};
		const changed = {
			...alert,
			selection: "away" as const,
			selectionLabel: "Away FC to win",
		};
		expect(selectShortlistChanges(state, [changed])).toEqual([
			{
				alert: changed,
				kind: "selection-changed",
				previousSelectionLabel: "Home FC to win",
			},
		]);
	});

	test("alerts again when a recorded selection re-enters the filter", () => {
		const recorded = recordAlerts(
			emptyForwardState(),
			[alert],
			"2026-12-27T20:00:00Z",
		);
		const state = {
			...recorded,
			lastCheck: {
				checkedAt: "2026-12-28T10:00:00Z",
				eligibleMatches: 20,
				qualifiers: [],
			},
		};
		expect(selectShortlistChanges(state, [alert])).toEqual([
			{ alert, kind: "reentered", previousSelectionLabel: null },
		]);
	});

	test("alerts when a recorded selection is replaced by a new qualifier", () => {
		const recorded = recordAlerts(
			emptyForwardState(),
			[alert],
			"2026-12-27T20:00:00Z",
		);
		const state = {
			...recorded,
			lastCheck: {
				checkedAt: "2026-12-28T10:00:00Z",
				eligibleMatches: 20,
				qualifiers: [],
			},
		};
		const changed = {
			...alert,
			selection: "away" as const,
			selectionLabel: "Away FC to win",
		};
		expect(selectShortlistChanges(state, [changed])).toEqual([
			{
				alert: changed,
				kind: "selection-changed",
				previousSelectionLabel: "Home FC to win",
			},
		]);
	});

	test("formats shortlist-change digests with the reason for each alert", () => {
		const changed = {
			...alert,
			eventId: "evt-2",
			selection: "away" as const,
			selectionLabel: "Away FC to win",
		};
		const text = formatShortlistChangeDigest(
			[
				{ alert, kind: "new", previousSelectionLabel: null },
				{
					alert: changed,
					kind: "selection-changed",
					previousSelectionLabel: "Home FC to win",
				},
				{ alert, kind: "reentered", previousSelectionLabel: null },
			],
			"Africa/Lagos",
			0.02,
		);
		expect(text).toContain("EPL SHORTLIST UPDATE");
		expect(text).toContain("NEW QUALIFYING PICK");
		expect(text).toContain("SELECTION CHANGED");
		expect(text).toContain("was <b>Home FC to win</b>");
		expect(text).toContain("BACK ABOVE +2.0% FILTER");
	});

	test("formats a readable HTML alert with minimum odds", () => {
		const text = formatAlertDigest([alert], "Africa/Lagos");
		expect(text).toContain("Home FC vs Away FC");
		expect(text).toContain("Value side: <b>Home FC to win</b>");
		expect(text).toContain("Market favourite: <b>Home FC</b> (50.0%)");
		expect(text).toContain("min odds <b>2.00</b>");
		expect(text).toContain("Edge +5.0%");
		expect(text).toContain("Torn City Bookie");
		expect(text).toContain("not a predicted winner");
	});

	test("history and status respect the minimum edge filter", () => {
		const state = emptyForwardState();
		const recorded = recordAlerts(
			state,
			[alert, { ...alert, eventId: "evt-2", expectedValue: 0.01 }],
			"2026-12-27T20:00:00Z",
		);
		expect(formatHistory(recorded.alerts, "Africa/Lagos", 0.02)).toContain(
			"Home FC vs Away FC",
		);
		expect(formatHistory(recorded.alerts, "Africa/Lagos", 0.02)).not.toContain(
			"Edge +1.0%",
		);
		const check = {
			checkedAt: "2026-12-27T20:00:00Z",
			eligibleMatches: 20,
			qualifiers: [alert],
		};
		expect(
			formatStatus({ ...recorded, lastCheck: check }, "Africa/Lagos", 0.02),
		).toContain("Edge filter: ≥ +2.0%");
	});

	test("sorts the alert digest by edge, highest first", () => {
		const lower = { ...alert, eventId: "evt-2", expectedValue: 0.01 };
		const higher = { ...alert, eventId: "evt-3", expectedValue: 0.12 };
		const text = formatAlertDigest([lower, higher], "Africa/Lagos");
		expect(text.indexOf("Edge +12.0%")).toBeLessThan(
			text.indexOf("Edge +1.0%"),
		);
		expect(text.indexOf("#1")).toBeLessThan(text.indexOf("#2"));
	});
});
