import { describe, expect, test } from "bun:test";

import { formatAlertDigest } from "./format";
import {
	alertIdFor,
	emptyForwardState,
	recordAlerts,
	selectNewAlerts,
} from "./ledger";
import type { ValueAlert } from "./value-alert";

const alert: ValueAlert = {
	eventId: "evt-1",
	commenceTime: "2026-12-29T19:30:00Z",
	homeTeam: "Home FC",
	awayTeam: "Away FC",
	selection: "home",
	selectionLabel: "Home FC to win",
	fairProbability: 0.5,
	minimumOdds: 2,
	bestPrice: 2.1,
	bookmakerKey: "book-a",
	bookmakerTitle: "Book A",
	expectedValue: 0.05,
};

describe("forward ledger", () => {
	test("alerts only the first qualifying selection per match", () => {
		const state = emptyForwardState();
		expect(selectNewAlerts(state, [alert])).toHaveLength(1);
		const next = recordAlerts(state, [alert], "2026-12-27T20:00:00Z");
		expect(next.alerts[0]?.alertId).toBe(alertIdFor(alert));
		expect(selectNewAlerts(next, [alert])).toEqual([]);
		expect(selectNewAlerts(next, [{ ...alert, selection: "away" }])).toEqual(
			[],
		);
	});

	test("formats a readable HTML alert with minimum odds", () => {
		const text = formatAlertDigest([alert], "Africa/Lagos");
		expect(text).toContain("Home FC vs Away FC");
		expect(text).toContain("Home FC to win");
		expect(text).toContain("Minimum odds: <b>2.00</b>");
		expect(text).toContain("edge +5.0%");
		expect(text).toContain("Torn City Bookie");
		expect(text).toContain("No bet is placed");
	});
});
