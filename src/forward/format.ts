import type { ForwardAlert, ForwardState } from "./ledger";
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

export function formatPick(alert: ValueAlert, timeZone: string): string {
	return [
		`<b>${escapeHtml(alert.homeTeam)} vs ${escapeHtml(alert.awayTeam)}</b>`,
		`Pick: <b>${escapeHtml(alert.selectionLabel)}</b>`,
		`Minimum odds: <b>${alert.minimumOdds.toFixed(2)}</b> · best found: ${alert.bestPrice.toFixed(2)} (${escapeHtml(alert.bookmakerTitle)})`,
		`Exchange fair chance: ${(alert.fairProbability * 100).toFixed(1)}% · edge +${(alert.expectedValue * 100).toFixed(1)}%`,
		`Kickoff: ${escapeHtml(kickoff(alert.commenceTime, timeZone))} Lagos`,
		"<i>On the Torn City Bookie, only take it if the price is at least the minimum odds.</i>",
	].join("\n");
}

export function formatAlertDigest(
	alerts: readonly ValueAlert[],
	timeZone: string,
): string {
	const header =
		alerts.length === 1
			? "🎯 <b>koboodds — EPL value alert</b>"
			: `🎯 <b>koboodds — ${alerts.length} EPL value alerts</b>`;
	const body = alerts
		.map((alert, index) => `${index + 1}. ${formatPick(alert, timeZone)}`)
		.join("\n\n");
	return `${header}\n\n${body}\n\n<i>Paper alert only. No bet is placed.</i>`;
}

export function formatHistory(
	alerts: readonly ForwardAlert[],
	timeZone: string,
): string {
	if (alerts.length === 0) {
		return "No forward alerts recorded yet.";
	}
	const recent = alerts.slice(-5).reverse();
	return [
		"<b>Recent forward alerts</b>",
		...recent.map(
			(alert) =>
				`• ${escapeHtml(alert.homeTeam)} vs ${escapeHtml(alert.awayTeam)} — <b>${escapeHtml(alert.selectionLabel)}</b> @ ${alert.bestPrice.toFixed(2)} (min ${alert.minimumOdds.toFixed(2)}) — ${escapeHtml(kickoff(alert.commenceTime, timeZone))}`,
		),
	].join("\n");
}

export function formatStatus(state: ForwardState): string {
	const check = state.lastCheck;
	const quota =
		state.quota?.remaining === null || state.quota === null
			? "unknown"
			: String(state.quota.remaining);
	if (check === null) {
		return `No check yet. Recorded alerts: ${state.alerts.length}. Odds API credits left: ${quota}.`;
	}
	return [
		"<b>koboodds forward alert status</b>",
		`Last check: ${escapeHtml(check.checkedAt)}`,
		`EPL matches checked: ${check.eligibleMatches}`,
		`Qualifying picks right now: ${check.qualifiers.length}`,
		`Alerts recorded: ${state.alerts.length}`,
		`Odds API credits left: ${quota}`,
		"<i>Paper alert only. No bet is placed.</i>",
	].join("\n");
}
