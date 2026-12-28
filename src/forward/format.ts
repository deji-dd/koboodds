import type { ForwardAlert, ForwardState, ShortlistChange } from "./ledger";
import type { ValueAlert } from "./value-alert";

export function escapeHtml(value: string): string {
	return value
		.replaceAll("&", "&amp;")
		.replaceAll("<", "&lt;")
		.replaceAll(">", "&gt;");
}

function kickoff(iso: string, timeZone: string): string {
	return new Intl.DateTimeFormat("en-GB", {
		timeZone,
		weekday: "short",
		day: "2-digit",
		month: "short",
		hour: "2-digit",
		minute: "2-digit",
		hourCycle: "h23",
	}).format(new Date(iso));
}

/** Highest expected-value edge first; ties by kickoff time, then event id. */
export function sortByEdge<
	T extends Pick<ValueAlert, "expectedValue" | "commenceTime" | "eventId">,
>(alerts: readonly T[]): T[] {
	return [...alerts].sort(
		(left, right) =>
			right.expectedValue - left.expectedValue ||
			left.commenceTime.localeCompare(right.commenceTime) ||
			left.eventId.localeCompare(right.eventId),
	);
}

export function formatPick(
	alert: ValueAlert,
	timeZone: string,
	rank?: number,
): string {
	const heading =
		rank === undefined
			? `<b>Edge +${(alert.expectedValue * 100).toFixed(1)}%</b>`
			: `<b>#${rank} · Edge +${(alert.expectedValue * 100).toFixed(1)}%</b>`;
	const lines = [
		heading,
		`<b>${escapeHtml(alert.homeTeam)} vs ${escapeHtml(alert.awayTeam)}</b>`,
	];
	if (
		typeof alert.marketFavouriteLabel === "string" &&
		typeof alert.marketFavouriteProbability === "number"
	) {
		lines.push(
			`Market favourite: <b>${escapeHtml(alert.marketFavouriteLabel)}</b> (${(alert.marketFavouriteProbability * 100).toFixed(1)}%)`,
		);
	}
	lines.push(
		`Value side: <b>${escapeHtml(alert.selectionLabel)}</b> — fair ${(alert.fairProbability * 100).toFixed(1)}%`,
		`Best <b>${alert.bestPrice.toFixed(2)}</b> (${escapeHtml(alert.bookmakerTitle)}) · min odds <b>${alert.minimumOdds.toFixed(2)}</b>`,
		`${escapeHtml(kickoff(alert.commenceTime, timeZone))} Lagos`,
	);
	return lines.join("\n");
}

export function formatAlertDigest(
	alerts: readonly ValueAlert[],
	timeZone: string,
): string {
	const sorted = sortByEdge(alerts);
	const header =
		sorted.length === 1
			? "🎯 <b>EPL VALUE ALERT</b>\n<i>A price edge, not a prediction</i>"
			: `🎯 <b>EPL VALUE ALERTS</b>\n<i>${sorted.length} picks · sorted by edge · not predictions</i>`;
	const body = sorted
		.map((alert, index) => formatPick(alert, timeZone, index + 1))
		.join("\n\n");
	return `${header}\n\n${body}\n\n<i>Paper alerts only. A value side is not a predicted winner. On the Torn City Bookie, take a pick only at or above the minimum odds.</i>`;
}

function shortlistChangeHeading(
	change: ShortlistChange,
	minimumEdge: number,
): string {
	switch (change.kind) {
		case "new":
			return "🆕 <b>NEW QUALIFYING PICK</b>";
		case "selection-changed":
			return `🔄 <b>SELECTION CHANGED</b> — was <b>${escapeHtml(change.previousSelectionLabel ?? "a different selection")}</b>`;
		case "reentered":
			return `↩️ <b>BACK ABOVE +${(minimumEdge * 100).toFixed(1)}% FILTER</b>`;
	}
}

/** A digest of changes to the current shortlist since the previous check. */
export function formatShortlistChangeDigest(
	changes: readonly ShortlistChange[],
	timeZone: string,
	minimumEdge = 0,
): string {
	const sorted = [...changes].sort(
		(left, right) =>
			right.alert.expectedValue - left.alert.expectedValue ||
			left.alert.commenceTime.localeCompare(right.alert.commenceTime) ||
			left.alert.eventId.localeCompare(right.alert.eventId),
	);
	const header = `🔔 <b>EPL SHORTLIST UPDATE</b>\n<i>${
		sorted.length === 1
			? "1 change since the last check"
			: `${sorted.length} changes since the last check`
	} · sorted by edge · not predictions</i>`;
	const body = sorted
		.map((change, index) => {
			return `${shortlistChangeHeading(change, minimumEdge)}\n${formatPick(change.alert, timeZone, index + 1)}`;
		})
		.join("\n\n");
	return `${header}\n\n${body}\n\n<i>Paper alerts only. A value side is not a predicted winner. The recorded paper pick stays the first qualifying selection for a match; later shortlist alerts do not replace it. On the Torn City Bookie, take a pick only at or above the minimum odds.</i>`;
}

export function formatHistory(
	alerts: readonly ForwardAlert[],
	timeZone: string,
	minimumEdge = 0,
): string {
	const filtered = alerts.filter((alert) => alert.expectedValue >= minimumEdge);
	if (filtered.length === 0) {
		return minimumEdge > 0
			? `No recorded alerts at or above +${(minimumEdge * 100).toFixed(1)}% edge yet.`
			: "No forward alerts recorded yet.";
	}
	const top = sortByEdge(filtered).slice(0, 10);
	return [
		`<b>Recorded alerts — highest edge first</b>\n<i>${filtered.length} at ≥ +${(minimumEdge * 100).toFixed(1)}% edge · showing ${top.length} · not predictions</i>`,
		...top.map((alert, index) => {
			return [
				`<b>#${index + 1} · +${(alert.expectedValue * 100).toFixed(1)}% edge</b>`,
				`${escapeHtml(alert.homeTeam)} vs ${escapeHtml(alert.awayTeam)} — <b>${escapeHtml(alert.selectionLabel)}</b>`,
				`Best ${alert.bestPrice.toFixed(2)} · min ${alert.minimumOdds.toFixed(2)} · ${escapeHtml(kickoff(alert.commenceTime, timeZone))}`,
			].join("\n");
		}),
	].join("\n\n");
}

export function formatStatus(
	state: ForwardState,
	timeZone = "Africa/Lagos",
	minimumEdge = 0,
): string {
	const check = state.lastCheck;
	const quota =
		state.quota?.remaining === null || state.quota === null
			? "unknown"
			: String(state.quota.remaining);
	if (check === null) {
		return `No check yet. Recorded alerts: ${state.alerts.length}. Odds API credits left: ${quota}.`;
	}
	return [
		"📊 <b>koboodds status</b>",
		`Last check: ${escapeHtml(kickoff(check.checkedAt, timeZone))} Lagos`,
		`EPL matches: ${check.eligibleMatches} · qualifying now: ${check.qualifiers.length}`,
		`Edge filter: ≥ +${(minimumEdge * 100).toFixed(1)}%`,
		`Alerts recorded: ${state.alerts.length}`,
		`Odds API credits left: ${quota}`,
		"<i>Paper only. No bet is placed.</i>",
	].join("\n");
}
