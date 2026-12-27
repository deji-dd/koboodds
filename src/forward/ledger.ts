import {
	existsSync,
	mkdirSync,
	readFileSync,
	renameSync,
	writeFileSync,
} from "node:fs";
import { dirname } from "node:path";

import type { OddsApiQuota } from "../odds/the-odds-api";
import type { ValueAlert } from "./value-alert";

export interface ForwardAlert extends ValueAlert {
	alertId: string;
	alertedAt: string;
}

export interface ForwardLastCheck {
	checkedAt: string;
	eligibleMatches: number;
	qualifiers: ValueAlert[];
}

export interface ForwardState {
	version: 1;
	alerts: ForwardAlert[];
	lastCheck: ForwardLastCheck | null;
	quota: OddsApiQuota | null;
}

export function emptyForwardState(): ForwardState {
	return { version: 1, alerts: [], lastCheck: null, quota: null };
}

export function loadForwardState(path: string): ForwardState {
	if (!existsSync(path)) {
		return emptyForwardState();
	}
	const parsed = JSON.parse(
		readFileSync(path, "utf8"),
	) as Partial<ForwardState>;
	if (parsed.version !== 1 || !Array.isArray(parsed.alerts)) {
		throw new Error(`Unsupported forward state file: ${path}`);
	}
	return {
		version: 1,
		alerts: parsed.alerts,
		lastCheck: parsed.lastCheck ?? null,
		quota: parsed.quota ?? null,
	};
}

export function saveForwardState(path: string, state: ForwardState): void {
	mkdirSync(dirname(path), { recursive: true });
	const temporary = `${path}.tmp`;
	writeFileSync(temporary, `${JSON.stringify(state, null, 2)}\n`);
	renameSync(temporary, path);
}

export function alertIdFor(alert: ValueAlert): string {
	return `${alert.eventId}:${alert.selection}`;
}

/** Only the first qualifying selection per match is alerted and recorded. */
export function selectNewAlerts(
	state: ForwardState,
	alerts: readonly ValueAlert[],
): ValueAlert[] {
	const seenEvents = new Set(state.alerts.map((alert) => alert.eventId));
	return alerts.filter((alert) => !seenEvents.has(alert.eventId));
}

export function recordAlerts(
	state: ForwardState,
	alerts: readonly ValueAlert[],
	alertedAt: string,
): ForwardState {
	const seenEvents = new Set(state.alerts.map((alert) => alert.eventId));
	const newRecords: ForwardAlert[] = alerts
		.filter((alert) => !seenEvents.has(alert.eventId))
		.map((alert) => ({ ...alert, alertId: alertIdFor(alert), alertedAt }));
	return { ...state, alerts: [...state.alerts, ...newRecords] };
}

export function updateLastCheck(
	state: ForwardState,
	checkedAt: string,
	eligibleMatches: number,
	qualifiers: readonly ValueAlert[],
	quota: OddsApiQuota,
): ForwardState {
	return {
		...state,
		lastCheck: { checkedAt, eligibleMatches, qualifiers: [...qualifiers] },
		quota,
	};
}
