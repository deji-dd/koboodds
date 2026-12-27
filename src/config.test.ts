import { describe, expect, test } from "bun:test";

import { loadConfig } from "./config";

const databaseUrl = "postgres://koboodds:test@127.0.0.1:5432/koboodds";

describe("loadConfig", () => {
	test("loads the required database URL and applies defaults", () => {
		const config = loadConfig({
			DATABASE_URL: databaseUrl,
			ODDS_API_KEY: "test-key",
		});

		expect(config).toEqual({
			nodeEnv: "development",
			databaseUrl,
			oddsApiKey: "test-key",
			oddsApiBaseUrl: "https://api.the-odds-api.com/v4",
			oddsPollMinutes: 60,
			paperBankrollUnits: 100,
			paperStakeUnits: 1,
			withholdingTaxRate: 0.05,
			timezone: "Africa/Lagos",
		});
	});

	test("allows an absent odds key before live calls are implemented", () => {
		const config = loadConfig({ DATABASE_URL: databaseUrl });
		expect(config.oddsApiKey).toBeNull();
	});

	test("reads overrides as numbers and strings", () => {
		const config = loadConfig({
			NODE_ENV: "test",
			DATABASE_URL: databaseUrl,
			ODDS_API_KEY: "key",
			ODDS_API_BASE_URL: "https://example.test/api",
			ODDS_POLL_MINUTES: "15",
			PAPER_BANKROLL_UNITS: "250.5",
			PAPER_STAKE_UNITS: "2.5",
			WITHHOLDING_TAX_RATE: "0",
			TIMEZONE: "UTC",
		});

		expect(config.nodeEnv).toBe("test");
		expect(config.oddsApiBaseUrl).toBe("https://example.test/api");
		expect(config.oddsPollMinutes).toBe(15);
		expect(config.paperBankrollUnits).toBe(250.5);
		expect(config.paperStakeUnits).toBe(2.5);
		expect(config.withholdingTaxRate).toBe(0);
		expect(config.timezone).toBe("UTC");
	});

	test("requires a postgres database URL without echoing secrets", () => {
		expect(() => loadConfig({})).toThrow("DATABASE_URL is required");
		expect(() =>
			loadConfig({ DATABASE_URL: "https://user:top-secret@example.test/db" }),
		).toThrow("DATABASE_URL must use the postgres protocol");
		try {
			loadConfig({ DATABASE_URL: "https://user:top-secret@example.test/db" });
		} catch (error) {
			expect(String(error)).not.toContain("top-secret");
		}
	});

	test("rejects invalid limits and ranges", () => {
		expect(() =>
			loadConfig({ DATABASE_URL: databaseUrl, PAPER_BANKROLL_UNITS: "0" }),
		).toThrow("PAPER_BANKROLL_UNITS must be greater than zero");
		expect(() =>
			loadConfig({
				DATABASE_URL: databaseUrl,
				PAPER_BANKROLL_UNITS: "1",
				PAPER_STAKE_UNITS: "2",
			}),
		).toThrow("PAPER_STAKE_UNITS cannot exceed PAPER_BANKROLL_UNITS");
		expect(() =>
			loadConfig({ DATABASE_URL: databaseUrl, WITHHOLDING_TAX_RATE: "1.1" }),
		).toThrow("WITHHOLDING_TAX_RATE must be between 0 and 1");
		expect(() =>
			loadConfig({ DATABASE_URL: databaseUrl, ODDS_POLL_MINUTES: "7.5" }),
		).toThrow("ODDS_POLL_MINUTES must be a whole number");
		expect(() =>
			loadConfig({ DATABASE_URL: databaseUrl, TIMEZONE: "Moon/Lagos" }),
		).toThrow("TIMEZONE must be a valid IANA timezone");
	});
});
