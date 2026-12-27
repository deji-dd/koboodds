import { describe, expect, test } from "bun:test";

import type { OddsApiBookmaker, OddsApiEvent } from "../odds/the-odds-api";
import { findValueAlerts } from "./value-alert";

function event(overrides: Partial<OddsApiEvent> = {}): OddsApiEvent {
	return {
		id: "evt-1",
		sport_key: "soccer_epl",
		commence_time: "2026-12-29T19:30:00Z",
		home_team: "Home FC",
		away_team: "Away FC",
		bookmakers: [bookmaker("betfair_ex_uk", "Betfair Exchange", [2, 3.5, 4])],
		...overrides,
	};
}

function bookmaker(
	key: string,
	title: string,
	prices: [number, number, number],
): OddsApiBookmaker {
	return {
		key,
		title,
		markets: [
			{
				key: "h2h",
				outcomes: [
					{ name: "Home FC", price: prices[0] },
					{ name: "Draw", price: prices[1] },
					{ name: "Away FC", price: prices[2] },
				],
			},
		],
	};
}

describe("findValueAlerts", () => {
	test("selects the outcome with the highest positive expected value", () => {
		const alerts = findValueAlerts(
			[
				event({
					bookmakers: [
						bookmaker("betfair_ex_uk", "Betfair Exchange", [2, 3.5, 4]),
						bookmaker("book-a", "Book A", [2.2, 3.3, 4.1]),
					],
				}),
			],
			Date.parse("2026-12-27T20:00:00Z"),
		);
		expect(alerts).toHaveLength(1);
		expect(alerts[0]?.selection).toBe("home");
		expect(alerts[0]?.bestPrice).toBe(2.2);
		expect(alerts[0]?.bookmakerTitle).toBe("Book A");
		expect(alerts[0]?.expectedValue).toBeGreaterThan(0);
	});

	test("returns no alert when no bookmaker beats fair value after vig", () => {
		const alerts = findValueAlerts(
			[
				event({
					bookmakers: [
						bookmaker("betfair_ex_uk", "Betfair Exchange", [2, 3.5, 4]),
						bookmaker("book-a", "Book A", [1.95, 3.3, 3.8]),
					],
				}),
			],
			Date.parse("2026-12-27T20:00:00Z"),
		);
		expect(alerts).toEqual([]);
	});

	test("does not use the exchange itself as a best price", () => {
		const alerts = findValueAlerts(
			[
				event({
					bookmakers: [
						bookmaker("betfair_ex_uk", "Betfair Exchange", [2, 3.5, 4]),
					],
				}),
			],
			Date.parse("2026-12-27T20:00:00Z"),
		);
		expect(alerts).toEqual([]);
	});

	test("distinguishes the market favourite from the value side", () => {
		const alerts = findValueAlerts(
			[
				event({
					bookmakers: [
						bookmaker("betfair_ex_uk", "Betfair Exchange", [1.8, 3.5, 5]),
						bookmaker("book-a", "Book A", [1.3, 3.0, 7.0]),
					],
				}),
			],
			Date.parse("2026-12-27T20:00:00Z"),
		);
		expect(alerts[0]?.selection).toBe("away");
		expect(alerts[0]?.marketFavouriteLabel).toBe("Home FC");
		expect(alerts[0]?.marketFavouriteProbability).toBeGreaterThan(
			alerts[0]?.fairProbability ?? 1,
		);
	});

	test("skips started events and incomplete markets", () => {
		const started = findValueAlerts(
			[
				event({
					commence_time: "2026-12-27T19:00:00Z",
					bookmakers: [
						bookmaker("betfair_ex_uk", "Betfair Exchange", [2, 3.5, 4]),
						bookmaker("book-a", "Book A", [2.2, 3.3, 4.1]),
					],
				}),
			],
			Date.parse("2026-12-27T20:00:00Z"),
		);
		expect(started).toEqual([]);

		const missingEx = event({
			bookmakers: [bookmaker("book-a", "Book A", [2.2, 3.3, 4.1])],
		});
		expect(
			findValueAlerts([missingEx], Date.parse("2026-12-27T20:00:00Z")),
		).toEqual([]);
	});
});
