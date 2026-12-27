import { describe, expect, test } from "bun:test";

import { loadForwardConfig } from "./config";

describe("loadForwardConfig", () => {
	test("uses defaults for a production-style quoted owner id", () => {
		const config = loadForwardConfig({
			ODDS_API_KEY: "test-key",
			TELEGRAM_BOT_TOKEN: "test-token",
			TELEGRAM_OWNER_ID: '"12345678"',
		});
		expect(config.telegramOwnerId).toBe(12345678);
		expect(config.telegramBotToken).toBe("test-token");
		expect(config.pollMinutes).toBe(120);
		expect(config.minimumEdge).toBe(0.02);
		expect(config.timeZone).toBe("Africa/Lagos");
		expect(config.oddsApiBaseUrl).toBe("https://api.the-odds-api.com/v4");
	});

	test("requires an ODDS_API_KEY and validates numeric settings", () => {
		expect(() => loadForwardConfig({})).toThrow("ODDS_API_KEY is required");
		expect(() =>
			loadForwardConfig({ ODDS_API_KEY: "k", FORWARD_POLL_MINUTES: "0" }),
		).toThrow("FORWARD_POLL_MINUTES must be a positive whole number");
		expect(() =>
			loadForwardConfig({ ODDS_API_KEY: "k", TELEGRAM_OWNER_ID: "me" }),
		).toThrow("TELEGRAM_OWNER_ID must be a positive whole number");
		expect(() =>
			loadForwardConfig({ ODDS_API_KEY: "k", FORWARD_MIN_EDGE: "2" }),
		).toThrow("FORWARD_MIN_EDGE must be a decimal fraction between 0 and 1");
	});
});
