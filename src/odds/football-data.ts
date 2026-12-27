export const HISTORICAL_SEASONS = [
	{ code: "1920", label: "2019/20" },
	{ code: "2021", label: "2020/21" },
	{ code: "2122", label: "2021/22" },
	{ code: "2223", label: "2022/23" },
	{ code: "2324", label: "2023/24" },
] as const;

export type MatchOutcome = "home" | "draw" | "away";

export interface FootballDataMatch {
	sourceEventId: string;
	season: string;
	date: string;
	kickoffAt: number;
	homeTeam: string;
	awayTeam: string;
	homeGoals: number;
	awayGoals: number;
	outcome: MatchOutcome;
	preClosingOdds: readonly [number, number, number];
	closingOdds: readonly [number, number, number];
	raw: Record<string, string>;
}

const REQUIRED_COLUMNS = [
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
] as const;

function parseCsvRows(text: string): string[][] {
	const rows: string[][] = [];
	let row: string[] = [];
	let field = "";
	let inQuotes = false;
	let started = false;

	const input = text.replace(/^\uFEFF/, "");
	for (let index = 0; index < input.length; index += 1) {
		const character = input[index];
		if (inQuotes) {
			if (character === '"' && input[index + 1] === '"') {
				field += '"';
				index += 1;
			} else if (character === '"') {
				inQuotes = false;
			} else {
				field += character;
			}
			continue;
		}

		if (character === '"') {
			inQuotes = true;
			started = true;
		} else if (character === ",") {
			row.push(field);
			field = "";
			started = true;
		} else if (character === "\n") {
			row.push(field);
			if (started || row.some((value) => value.length > 0)) {
				rows.push(row);
			}
			row = [];
			field = "";
			started = false;
		} else if (character !== "\r") {
			field += character;
			started = true;
		}
	}

	if (inQuotes) {
		throw new Error("CSV ended inside a quoted field");
	}
	if (started || field.length > 0 || row.length > 0) {
		row.push(field);
		rows.push(row);
	}
	return rows;
}

function timezoneOffsetMs(date: Date, timeZone: string): number {
	const parts = new Intl.DateTimeFormat("en-GB", {
		timeZone,
		year: "numeric",
		month: "2-digit",
		day: "2-digit",
		hour: "2-digit",
		minute: "2-digit",
		second: "2-digit",
		hourCycle: "h23",
	}).formatToParts(date);

	const values: Record<string, number> = {};
	for (const part of parts) {
		if (part.type !== "literal") {
			values[part.type] = Number(part.value);
		}
	}
	const asUtc = Date.UTC(
		values.year ?? 0,
		(values.month ?? 1) - 1,
		values.day ?? 1,
		values.hour ?? 0,
		values.minute ?? 0,
		values.second ?? 0,
	);
	return asUtc - date.getTime();
}

/** Convert a Europe/London date and HH:MM to UTC epoch milliseconds. */
export function londonKickoffToUtcMs(date: string, time: string): number {
	const dateMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
	const timeMatch = /^(\d{2}):(\d{2})$/.exec(time);
	if (dateMatch === null || timeMatch === null) {
		throw new Error(`Invalid date/time: ${date} ${time}`);
	}

	const naiveUtc = Date.UTC(
		Number(dateMatch[1]),
		Number(dateMatch[2]) - 1,
		Number(dateMatch[3]),
		Number(timeMatch[1]),
		Number(timeMatch[2]),
	);
	let timestamp = naiveUtc;
	for (let iteration = 0; iteration < 3; iteration += 1) {
		const offset = timezoneOffsetMs(new Date(timestamp), "Europe/London");
		const next = naiveUtc - offset;
		if (next === timestamp) {
			break;
		}
		timestamp = next;
	}
	return timestamp;
}

/** Return the Europe/London calendar date for a UTC epoch millisecond value. */
export function londonDateFromUtcMs(epochMs: number): string {
	const values: Record<string, string> = {};
	for (const part of new Intl.DateTimeFormat("en-GB", {
		timeZone: "Europe/London",
		year: "numeric",
		month: "2-digit",
		day: "2-digit",
	}).formatToParts(new Date(epochMs))) {
		if (part.type !== "literal") {
			values[part.type] = part.value;
		}
	}
	return `${values.year}-${values.month}-${values.day}`;
}

function isoDateFromDdMmYyyy(value: string): string {
	const match = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(value);
	if (match === null) {
		throw new Error(`Invalid source date: ${value}`);
	}
	return `${match[3]}-${match[2]}-${match[1]}`;
}

function parseFiniteNumber(value: string | undefined, field: string): number {
	const number = Number(value);
	if (value === undefined || value.trim() === "" || !Number.isFinite(number)) {
		throw new Error(`Invalid ${field}: ${value ?? "<missing>"}`);
	}
	return number;
}

function parseOdds(
	row: Record<string, string>,
	names: readonly [string, string, string],
): [number, number, number] {
	const values = names.map((name) => parseFiniteNumber(row[name], name));
	if (values.some((value) => value <= 1)) {
		throw new Error(`Odds must be greater than one: ${names.join("/")}`);
	}
	return [values[0] as number, values[1] as number, values[2] as number];
}

function outcomeFromScore(homeGoals: number, awayGoals: number): MatchOutcome {
	if (homeGoals > awayGoals) {
		return "home";
	}
	if (homeGoals < awayGoals) {
		return "away";
	}
	return "draw";
}

export function parseFootballDataSeasonCsv(
	text: string,
	season: string,
): FootballDataMatch[] {
	const rows = parseCsvRows(text);
	if (rows.length < 2) {
		throw new Error("CSV has no data rows");
	}
	const headers = (rows[0] ?? []).map((header) => header.trim());
	const missing = REQUIRED_COLUMNS.filter(
		(column) => !headers.includes(column),
	);
	if (missing.length > 0) {
		throw new Error(`CSV is missing columns: ${missing.join(", ")}`);
	}
	const headerIndex = new Map(headers.map((header, index) => [header, index]));

	return rows.slice(1).map((fields, rowIndex) => {
		const raw: Record<string, string> = {};
		for (const [header, index] of headerIndex) {
			raw[header] = fields[index] ?? "";
		}
		const date = isoDateFromDdMmYyyy(raw.Date ?? "");
		const time = (raw.Time ?? "").trim();
		const homeGoals = parseFiniteNumber(raw.FTHG, "FTHG");
		const awayGoals = parseFiniteNumber(raw.FTAG, "FTAG");
		if (
			!Number.isInteger(homeGoals) ||
			!Number.isInteger(awayGoals) ||
			homeGoals < 0 ||
			awayGoals < 0
		) {
			throw new Error(`Invalid score on CSV row ${rowIndex + 2}`);
		}
		const outcome = outcomeFromScore(homeGoals, awayGoals);
		const sourceOutcome = { H: "home", D: "draw", A: "away" }[raw.FTR ?? ""];
		if (sourceOutcome !== outcome) {
			throw new Error(`FTR does not match score on CSV row ${rowIndex + 2}`);
		}

		return {
			sourceEventId: `${season}|${date}|${raw.HomeTeam}|${raw.AwayTeam}`,
			season,
			date,
			kickoffAt: londonKickoffToUtcMs(date, time),
			homeTeam: raw.HomeTeam ?? "",
			awayTeam: raw.AwayTeam ?? "",
			homeGoals,
			awayGoals,
			outcome,
			preClosingOdds: parseOdds(raw, ["VCH", "VCD", "VCA"]),
			closingOdds: parseOdds(raw, ["VCCH", "VCCD", "VCCA"]),
			raw,
		};
	});
}
