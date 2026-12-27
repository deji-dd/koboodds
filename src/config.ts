export type NodeEnvironment = "development" | "production" | "test";

export interface AppConfig {
	nodeEnv: NodeEnvironment;
	databaseUrl: string;
	oddsApiKey: string | null;
	oddsApiBaseUrl: string;
	oddsPollMinutes: number;
	paperBankrollUnits: number;
	paperStakeUnits: number;
	withholdingTaxRate: number;
	timezone: string;
}

type EnvSource = Readonly<Record<string, string | undefined>>;

const DEFAULT_ODDS_API_BASE_URL = "https://api.the-odds-api.com/v4";
const DEFAULT_ODDS_POLL_MINUTES = 60;
const DEFAULT_PAPER_BANKROLL_UNITS = 100;
const DEFAULT_PAPER_STAKE_UNITS = 1;
const DEFAULT_WITHHOLDING_TAX_RATE = 0.05;
const DEFAULT_TIMEZONE = "Africa/Lagos";

function nonEmpty(value: string | undefined): string | undefined {
	const text = value?.trim();
	return text ? text : undefined;
}

function requiredText(env: EnvSource, name: string): string {
	const value = nonEmpty(env[name]);
	if (value === undefined) {
		throw new Error(`${name} is required`);
	}
	return value;
}

function numberValue(env: EnvSource, name: string, fallback: number): number {
	const text = nonEmpty(env[name]);
	const value = text === undefined ? fallback : Number(text);
	if (!Number.isFinite(value)) {
		throw new Error(`${name} must be a finite number`);
	}
	return value;
}

function positiveNumber(
	env: EnvSource,
	name: string,
	fallback: number,
): number {
	const value = numberValue(env, name, fallback);
	if (value <= 0) {
		throw new Error(`${name} must be greater than zero`);
	}
	return value;
}

function positiveInteger(
	env: EnvSource,
	name: string,
	fallback: number,
): number {
	const value = positiveNumber(env, name, fallback);
	if (!Number.isInteger(value)) {
		throw new Error(`${name} must be a whole number`);
	}
	return value;
}

function readNodeEnvironment(env: EnvSource): NodeEnvironment {
	const value = nonEmpty(env.NODE_ENV) ?? "development";
	if (value !== "development" && value !== "production" && value !== "test") {
		throw new Error("NODE_ENV must be one of development, production or test");
	}
	return value;
}

function readDatabaseUrl(env: EnvSource): string {
	const value = requiredText(env, "DATABASE_URL");
	let url: URL;
	try {
		url = new URL(value);
	} catch {
		throw new Error("DATABASE_URL must be a valid postgres URL");
	}
	if (url.protocol !== "postgres:" && url.protocol !== "postgresql:") {
		throw new Error("DATABASE_URL must use the postgres protocol");
	}
	return value;
}

function readOddsApiBaseUrl(env: EnvSource): string {
	const value = nonEmpty(env.ODDS_API_BASE_URL) ?? DEFAULT_ODDS_API_BASE_URL;
	let url: URL;
	try {
		url = new URL(value);
	} catch {
		throw new Error("ODDS_API_BASE_URL must be a valid URL");
	}
	if (url.protocol !== "https:" && url.protocol !== "http:") {
		throw new Error("ODDS_API_BASE_URL must use http or https");
	}
	return value;
}

function readTaxRate(env: EnvSource): number {
	const value = numberValue(
		env,
		"WITHHOLDING_TAX_RATE",
		DEFAULT_WITHHOLDING_TAX_RATE,
	);
	if (value < 0 || value > 1) {
		throw new Error("WITHHOLDING_TAX_RATE must be between 0 and 1");
	}
	return value;
}

function readTimezone(env: EnvSource): string {
	const value = nonEmpty(env.TIMEZONE) ?? DEFAULT_TIMEZONE;
	try {
		new Intl.DateTimeFormat("en-US", { timeZone: value }).format(0);
	} catch {
		throw new Error("TIMEZONE must be a valid IANA timezone");
	}
	return value;
}

export function loadConfig(env: EnvSource = process.env): AppConfig {
	const paperBankrollUnits = positiveNumber(
		env,
		"PAPER_BANKROLL_UNITS",
		DEFAULT_PAPER_BANKROLL_UNITS,
	);
	const paperStakeUnits = positiveNumber(
		env,
		"PAPER_STAKE_UNITS",
		DEFAULT_PAPER_STAKE_UNITS,
	);
	if (paperStakeUnits > paperBankrollUnits) {
		throw new Error("PAPER_STAKE_UNITS cannot exceed PAPER_BANKROLL_UNITS");
	}

	return {
		nodeEnv: readNodeEnvironment(env),
		databaseUrl: readDatabaseUrl(env),
		oddsApiKey: nonEmpty(env.ODDS_API_KEY) ?? null,
		oddsApiBaseUrl: readOddsApiBaseUrl(env),
		oddsPollMinutes: positiveInteger(
			env,
			"ODDS_POLL_MINUTES",
			DEFAULT_ODDS_POLL_MINUTES,
		),
		paperBankrollUnits,
		paperStakeUnits,
		withholdingTaxRate: readTaxRate(env),
		timezone: readTimezone(env),
	};
}
