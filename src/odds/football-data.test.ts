import { describe, expect, test } from "bun:test";

import {
	londonDateFromUtcMs,
	londonKickoffToUtcMs,
	parseFootballDataSeasonCsv,
} from "./football-data";

const header = [
	"Div",
	"Date",
	"Time",
	"HomeTeam",
	"AwayTeam",
	"FTHG",
	"FTAG",
	"FTR",
	"VCH",
	"VCD",
	"VCA",
	"VCCH",
	"VCCD",
	"VCCA",
].join(",");

const row =
	"E0,09/08/2019,20:00,Liverpool,Norwich,4,1,H,1.14,9.5,21,1.12,10,24";

describe("football-data CSV", () => {
	test("parses one complete match and keeps the raw row", () => {
		const matches = parseFootballDataSeasonCsv(
			`${header}\n${row}\n`,
			"2019/20",
		);
		expect(matches).toHaveLength(1);
		const match = matches[0]!;
		expect(match.sourceEventId).toBe("2019/20|2019-08-09|Liverpool|Norwich");
		expect(match.kickoffAt).toBe(Date.parse("2019-08-09T19:00:00Z"));
		expect(match.homeGoals).toBe(4);
		expect(match.awayGoals).toBe(1);
		expect(match.outcome).toBe("home");
		expect(match.preClosingOdds).toEqual([1.14, 9.5, 21]);
		expect(match.closingOdds).toEqual([1.12, 10, 24]);
		expect(match.raw.VCH).toBe("1.14");
	});

	test("handles quotes and a BOM", () => {
		const quotedRow = `${header}\nE0,09/08/2019,20:00,"A, FC",Norwich,0,0,D,2,3,4,2,3.5,4.5`;
		const matches = parseFootballDataSeasonCsv(`\uFEFF${quotedRow}`, "2019/20");
		expect(matches[0]?.homeTeam).toBe("A, FC");
		expect(matches[0]?.outcome).toBe("draw");
	});

	test("rejects missing odds, invalid scores and contradictory results", () => {
		const missingOdds = row.replace(",1.14,", ",,");
		expect(() =>
			parseFootballDataSeasonCsv(`${header}\n${missingOdds}\n`, "2019/20"),
		).toThrow("Invalid VCH");
		expect(() =>
			parseFootballDataSeasonCsv(
				`${header}\n${row.replace(",4,1,H,", ",x,1,H,")}\n`,
				"2019/20",
			),
		).toThrow("Invalid FTHG");
		expect(() =>
			parseFootballDataSeasonCsv(
				`${header}\n${row.replace(",4,1,H,", ",4,1,D,")}\n`,
				"2019/20",
			),
		).toThrow("FTR does not match score");
	});

	test("rejects a file missing a required column", () => {
		const withoutClosing = header.replace(",VCCA", "");
		expect(() =>
			parseFootballDataSeasonCsv(`${withoutClosing}\n${row}\n`, "2019/20"),
		).toThrow("CSV is missing columns: VCCA");
	});
});

describe("Europe/London kickoff conversion", () => {
	test("converts summer and winter local times to UTC", () => {
		expect(londonKickoffToUtcMs("2019-08-09", "20:00")).toBe(
			Date.parse("2019-08-09T19:00:00Z"),
		);
		expect(londonKickoffToUtcMs("2023-12-26", "20:00")).toBe(
			Date.parse("2023-12-26T20:00:00Z"),
		);
	});

	test("gets the match date back from the stored kickoff", () => {
		expect(londonDateFromUtcMs(Date.parse("2019-08-09T19:00:00Z"))).toBe(
			"2019-08-09",
		);
		expect(londonDateFromUtcMs(Date.parse("2023-12-26T20:00:00Z"))).toBe(
			"2023-12-26",
		);
	});
});
