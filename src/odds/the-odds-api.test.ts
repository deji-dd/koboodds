import { describe, expect, test } from "bun:test";

import { fetchEplOdds } from "./the-odds-api";

describe("fetchEplOdds", () => {
	test("requests EPL h2h in the UK region and reads quota headers", async () => {
		const captured: { url: URL | null; headers: HeadersInit | undefined } = {
			url: null,
			headers: undefined,
		};
		const response = new Response(
			JSON.stringify([
				{
					id: "evt",
					sport_key: "soccer_epl",
					commence_time: "2026-12-29T19:30:00Z",
					home_team: "Home",
					away_team: "Away",
					bookmakers: [],
				},
			]),
			{
				status: 200,
				headers: {
					"content-type": "application/json",
					"x-requests-remaining": "498",
					"x-requests-used": "2",
					"x-requests-last": "1",
				},
			},
		);
		const snapshot = await fetchEplOdds({
			apiKey: "test-key",
			fetchImpl: async (input: string | URL | Request, init?: RequestInit) => {
				captured.url = new URL(String(input));
				captured.headers = init?.headers;
				return response;
			},
			now: new Date("2026-12-27T20:00:00Z"),
		});
		expect(captured.url?.pathname).toBe("/v4/sports/soccer_epl/odds/");
		expect(captured.url?.searchParams.get("regions")).toBe("uk");
		expect(captured.url?.searchParams.get("markets")).toBe("h2h");
		expect(captured.url?.searchParams.get("oddsFormat")).toBe("decimal");
		expect(captured.url?.searchParams.get("apiKey")).toBeNull();
		expect(captured.headers).toEqual({ "x-api-key": "test-key" });
		expect(snapshot.events).toHaveLength(1);
		expect(snapshot.fetchedAt).toBe("2026-12-27T20:00:00.000Z");
		expect(snapshot.quota).toEqual({ remaining: 498, used: 2, last: 1 });
	});

	test("does not put the key in an error message", async () => {
		await expect(
			fetchEplOdds({
				apiKey: "secret-key",
				fetchImpl: async () => new Response("no", { status: 401 }),
			}),
		).rejects.toThrow("The Odds API request failed: HTTP 401");
	});
});
