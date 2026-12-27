export interface ForwardConfig {
	oddsApiKey: string;
	oddsApiBaseUrl: string;
	telegramBotToken: string | null;
	telegramOwnerId: number | null;
	telegramChatId: number | null;
	pollMinutes: number;
	minimumEdge: number;
	timeZone: string;
	statePath: string;
}

type EnvSource = Readonly<Record<string, string | undefined>>;

const DEFAULT_ODDS_API_BASE_URL = "https://api.the-odds-api.com/v4";
const DEFAULT_TIME_ZONE = "Africa/Lagos";
const DEFAULT_POLL_MINUTES = 120;
const DEFAULT_MINIMUM_EDGE = 0.02;
const DEFAULT_STATE_PATH = "research/data/forward-state.json";

function text(value: string | undefined): string | undefined {
	let trimmed = value?.trim();
	if (!trimmed) {
		return undefined;
	}
	if (
		(trimmed.startsWith('"') && trimmed.endsWith('"')) ||
		(trimmed.startsWith("'") && trimmed.endsWith("'"))
	) {
		trimmed = trimmed.slice(1, -1).trim();
	}
	return trimmed || undefined;
}

function optionalInteger(
	value: string | undefined,
	name: string,
): number | null {
	const trimmed = text(value);
	if (trimmed === undefined) {
		return null;
	}
	const number = Number(trimmed);
	if (!Number.isInteger(number) || number <= 0) {
		throw new Error(`${name} must be a positive whole number`);
	}
	return number;
}

function positiveInteger(
	value: string | undefined,
	name: string,
	fallback: number,
): number {
	const trimmed = text(value);
	if (trimmed === undefined) {
		return fallback;
	}
	const number = Number(trimmed);
	if (!Number.isInteger(number) || number <= 0) {
		throw new Error(`${name} must be a positive whole number`);
	}
	return number;
}

function edgeFraction(value: string | undefined, fallback: number): number {
	const trimmed = text(value);
	if (trimmed === undefined) {
		return fallback;
	}
	const number = Number(trimmed);
	if (!Number.isFinite(number) || number < 0 || number > 1) {
		throw new Error(
			"FORWARD_MIN_EDGE must be a decimal fraction between 0 and 1 (for example 0.02 for 2%)",
		);
	}
	return number;
}

/**
 * Configuration for the forward EPL alert bot. This deliberately does not
 * require the database: the forward ledger is a small local JSON file.
 */
export function loadForwardConfig(env: EnvSource = process.env): ForwardConfig {
	const oddsApiKey = text(env.ODDS_API_KEY);
	if (oddsApiKey === undefined) {
		throw new Error("ODDS_API_KEY is required for the forward alert bot");
	}
	const timeZone = text(env.TIMEZONE) ?? DEFAULT_TIME_ZONE;
	try {
		new Intl.DateTimeFormat("en-GB", { timeZone }).format(0);
	} catch {
		throw new Error("TIMEZONE must be a valid IANA timezone");
	}
	return {
		oddsApiKey,
		oddsApiBaseUrl:
			text(env.ODDS_API_BASE_URL)?.replace(/\/+$/, "") ??
			DEFAULT_ODDS_API_BASE_URL,
		telegramBotToken: text(env.TELEGRAM_BOT_TOKEN) ?? null,
		telegramOwnerId: optionalInteger(
			env.TELEGRAM_OWNER_ID,
			"TELEGRAM_OWNER_ID",
		),
		telegramChatId: optionalInteger(env.TELEGRAM_CHAT_ID, "TELEGRAM_CHAT_ID"),
		pollMinutes: positiveInteger(
			env.FORWARD_POLL_MINUTES,
			"FORWARD_POLL_MINUTES",
			DEFAULT_POLL_MINUTES,
		),
		minimumEdge: edgeFraction(env.FORWARD_MIN_EDGE, DEFAULT_MINIMUM_EDGE),
		timeZone,
		statePath: text(env.FORWARD_STATE_PATH) ?? DEFAULT_STATE_PATH,
	};
}
