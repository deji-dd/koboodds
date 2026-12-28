import { Bot } from "grammy";

import { loadForwardConfig } from "../src/forward/config";
import {
	formatAlertDigest,
	formatHistory,
	formatShortlistChangeDigest,
	formatStatus,
} from "../src/forward/format";
import {
	loadForwardState,
	recordAlerts,
	saveForwardState,
	selectShortlistChanges,
	updateLastCheck,
} from "../src/forward/ledger";
import { findValueAlerts } from "../src/forward/value-alert";
import { fetchEplOdds } from "../src/odds/the-odds-api";

const config = loadForwardConfig();
if (config.telegramBotToken === null) {
	console.error(
		"TELEGRAM_BOT_TOKEN is missing. Create a fresh bot via @BotFather and put the token in .env.development.",
	);
	process.exit(1);
}
if (config.telegramOwnerId === null) {
	console.error(
		"TELEGRAM_OWNER_ID is missing. Put your numeric Telegram user id in .env.development.",
	);
	process.exit(1);
}

const bot = new Bot(config.telegramBotToken);
const chatId = config.telegramChatId ?? config.telegramOwnerId;
let state = loadForwardState(config.statePath);
let busy = false;
let lastSuccessfulCheckAt: string | null = null;

async function runCheck(sendAlerts: boolean): Promise<{
	eligibleMatches: number;
	qualifiers: number;
	alertChanges: number;
}> {
	if (busy) {
		throw new Error("A check is already running");
	}
	if (
		state.quota?.remaining !== null &&
		state.quota?.remaining !== undefined &&
		state.quota.remaining <= 10
	) {
		throw new Error(
			`Odds API quota guard: only ${state.quota.remaining} credits remain`,
		);
	}
	busy = true;
	try {
		const snapshot = await fetchEplOdds({
			apiKey: config.oddsApiKey,
			baseUrl: config.oddsApiBaseUrl,
		});
		const nowMs = Date.parse(snapshot.fetchedAt);
		const upcoming = snapshot.events.filter(
			(event) => Date.parse(event.commence_time) > nowMs,
		);
		const allQualifiers = findValueAlerts(snapshot.events, nowMs);
		const qualifiers = allQualifiers.filter(
			(alert) => alert.expectedValue >= config.minimumEdge,
		);
		const changes = selectShortlistChanges(state, qualifiers);
		let nextState = updateLastCheck(
			state,
			snapshot.fetchedAt,
			upcoming.length,
			qualifiers,
			snapshot.quota,
		);
		if (sendAlerts && changes.length > 0) {
			await bot.api.sendMessage(
				chatId,
				formatShortlistChangeDigest(
					changes,
					config.timeZone,
					config.minimumEdge,
				),
				{ parse_mode: "HTML" },
			);
			nextState = recordAlerts(
				nextState,
				changes.map((change) => change.alert),
				snapshot.fetchedAt,
			);
		}
		state = nextState;
		saveForwardState(config.statePath, state);
		lastSuccessfulCheckAt = snapshot.fetchedAt;
		return {
			eligibleMatches: upcoming.length,
			qualifiers: qualifiers.length,
			alertChanges: changes.length,
		};
	} finally {
		busy = false;
	}
}

function commandGuard(): void {
	// grammY middleware is installed below.
}

bot.use(async (ctx, next) => {
	if (ctx.from?.id !== config.telegramOwnerId || ctx.chat?.type !== "private") {
		return;
	}
	await next();
});

bot.command("start", (ctx) =>
	ctx.reply(
		[
			"<b>koboodds — EPL value alerts</b>",
			"",
			"Private, paper-only alerts for the sharp-book-value lead.",
			"An alert is a price edge, not a prediction of the winner.",
			"No bets are placed; no Torn City login is used.",
			"",
			"/shortlist — picks from the latest odds check",
			"/refresh — check current odds now (costs one Odds API credit)",
			"/status — last check, alerts and API credits",
			"/history — recorded alerts, highest edge first",
			"/help — this message",
		].join("\n"),
		{ parse_mode: "HTML" },
	),
);

bot.command("help", (ctx) =>
	ctx.reply(
		[
			"<b>Commands</b>",
			"/shortlist — picks from the latest odds check",
			"/refresh — check current odds now (costs one Odds API credit)",
			"/status — last check, alerts and API credits",
			"/history — recorded alerts, highest edge first",
			"/help — this message",
			"",
			"An alert shows the market favourite, the value side and minimum odds. The value side is not a predicted winner. Check the Torn City Bookie yourself; the bot does not touch Torn City.",
		].join("\n"),
		{ parse_mode: "HTML" },
	),
);

bot.command("shortlist", async (ctx) => {
	const check = state.lastCheck;
	if (check === null) {
		return ctx.reply("No check yet. Use /refresh first.");
	}
	if (check.qualifiers.length === 0) {
		return ctx.reply(
			`No qualifying picks in the latest snapshot (${check.checkedAt}).`,
		);
	}
	return ctx.reply(
		`Latest snapshot: ${check.checkedAt}\n\n${formatAlertDigest(check.qualifiers, config.timeZone)}`,
		{ parse_mode: "HTML" },
	);
});

bot.command("refresh", async (ctx) => {
	try {
		const result = await runCheck(true);
		return ctx.reply(
			`Checked ${result.eligibleMatches} upcoming EPL matches. Picks above the +${(config.minimumEdge * 100).toFixed(1)}% edge filter: ${result.qualifiers}. Shortlist-change alerts sent: ${result.alertChanges}.`,
		);
	} catch (error) {
		return ctx.reply(
			`Refresh failed: ${error instanceof Error ? error.message : String(error)}`,
		);
	}
});

bot.command("status", (ctx) =>
	ctx.reply(formatStatus(state, config.timeZone, config.minimumEdge), {
		parse_mode: "HTML",
	}),
);

bot.command("history", (ctx) =>
	ctx.reply(formatHistory(state.alerts, config.timeZone, config.minimumEdge), {
		parse_mode: "HTML",
	}),
);

bot.catch((error) => {
	console.error("forward bot error:", error.message);
});

await bot.init();
const port = Number(process.env.PORT ?? 3006);
if (!Number.isInteger(port) || port <= 0 || port > 65_535) {
	throw new Error("PORT must be a valid TCP port");
}
const healthServer = Bun.serve({
	port,
	hostname: "0.0.0.0",
	fetch(request): Response {
		const url = new URL(request.url);
		if (url.pathname !== "/health") {
			return new Response("not found", { status: 404 });
		}
		const maxAgeMs = Math.max(config.pollMinutes * 3 * 60_000, 30 * 60_000);
		const fresh =
			lastSuccessfulCheckAt !== null &&
			Date.now() - Date.parse(lastSuccessfulCheckAt) < maxAgeMs;
		return Response.json(
			{
				ok: fresh,
				lastCheckAt: lastSuccessfulCheckAt,
				alerts: state.alerts.length,
			},
			{ status: fresh ? 200 : 503 },
		);
	},
});
await bot.api
	.setMyCommands([
		{ command: "start", description: "What this bot is" },
		{ command: "shortlist", description: "Picks from the latest odds check" },
		{ command: "refresh", description: "Check current odds now" },
		{ command: "status", description: "Last check and API credits" },
		{ command: "history", description: "Recorded alerts, highest edge first" },
		{ command: "help", description: "Command list" },
	])
	.catch((error: unknown) => {
		console.warn(
			"could not set bot commands:",
			error instanceof Error ? error.message : String(error),
		);
	});
await runCheck(true).catch((error: unknown) => {
	console.error(
		"initial odds check failed:",
		error instanceof Error ? error.message : String(error),
	);
});
const interval = setInterval(() => {
	void runCheck(true).catch((error: unknown) => {
		console.error(
			"scheduled odds check failed:",
			error instanceof Error ? error.message : String(error),
		);
	});
}, config.pollMinutes * 60_000);
const stopTimers = (): void => {
	clearInterval(interval);
	healthServer.stop(true);
};
process.once("SIGINT", () => {
	stopTimers();
	void bot.stop();
});
process.once("SIGTERM", () => {
	stopTimers();
	void bot.stop();
});
console.log(
	`koboodds forward bot running: polling every ${config.pollMinutes} minutes; health on :${port}.`,
);
try {
	await bot.start({
		allowed_updates: ["message"],
		onStart: () => {
			console.log("Telegram long polling started.");
		},
	});
} finally {
	stopTimers();
}
