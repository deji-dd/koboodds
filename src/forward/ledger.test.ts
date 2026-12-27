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
		expect(text).toContain("Value side: <b>Home FC to win</b>");
		expect(text).toContain("Market favourite: <b>Home FC</b> (50.0%)");
		expect(text).toContain("min odds <b>2.00</b>");
		expect(text).toContain("Edge +5.0%");
		expect(text).toContain("Torn City Bookie");
		expect(text).toContain("not a predicted winner");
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
