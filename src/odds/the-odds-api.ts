export interface OddsApiOutcome {
	name: string;
	price: number;
}

export interface OddsApiMarket {
	key: string;
	last_update?: string;
	outcomes: OddsApiOutcome[];
}

export interface OddsApiBookmaker {
	key: string;
	title: string;
	last_update?: string;
	markets: OddsApiMarket[];
}

export interface OddsApiEvent {
	id: string;
	sport_key: string;
	sport_title?: string;
	commence_time: string;
	home_team: string;
	away_team: string;
	bookmakers: OddsApiBookmaker[];
}

export interface OddsApiQuota {
	remaining: number | null;
	used: number | null;
	last: number | null;
}

export interface OddsApiSnapshot {
	events: OddsApiEvent[];
	fetchedAt: string;
	quota: OddsApiQuota;
}

export type FetchLike = (
	input: string | URL | Request,
	init?: RequestInit,
) => Promise<Response>;

export interface FetchEplOddsOptions {
	apiKey: string;
	baseUrl?: string;
	fetchImpl?: FetchLike;
	now?: Date;
}

const DEFAULT_BASE_URL = "https://api.the-odds-api.com/v4";

function parseQuota(headers: Headers): OddsApiQuota {
	const parse = (name: string): number | null => {
		const raw = headers.get(name);
		if (raw === null || raw.trim() === "") {
			return null;
		}
		const value = Number(raw);
		return Number.isFinite(value) ? value : null;
	};
	return {
		remaining: parse("x-requests-remaining"),
		used: parse("x-requests-used"),
		last: parse("x-requests-last"),
	};
}

/**
 * Fetch current EPL 1X2 odds from The Odds API. The key is sent in the
 * x-api-key header, never in the URL or an error message.
 *
 * One request costs one region (uk) x one market (h2h) = 1 credit.
 */
export async function fetchEplOdds(
	options: FetchEplOddsOptions,
): Promise<OddsApiSnapshot> {
	const baseUrl = (options.baseUrl ?? DEFAULT_BASE_URL).replace(/\/+$/, "");
	const url = new URL(`${baseUrl}/sports/soccer_epl/odds/`);
	url.searchParams.set("regions", "uk");
	url.searchParams.set("markets", "h2h");
	url.searchParams.set("oddsFormat", "decimal");
	const fetchImpl = options.fetchImpl ?? fetch;
	const response = await fetchImpl(url, {
		headers: { "x-api-key": options.apiKey },
	});
	if (!response.ok) {
		throw new Error(`The Odds API request failed: HTTP ${response.status}`);
	}
	const data: unknown = await response.json();
	if (!Array.isArray(data)) {
		throw new Error("The Odds API returned a non-array response");
	}
	return {
		events: data as OddsApiEvent[],
		fetchedAt: (options.now ?? new Date()).toISOString(),
		quota: parseQuota(response.headers),
	};
}
