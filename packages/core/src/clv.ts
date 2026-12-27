import { impliedProbability, type OptionalDecimalOdds } from "./odds";

export interface ClvObservation {
	oddsTaken: OptionalDecimalOdds;
	oddsClose: OptionalDecimalOdds;
}

function validPrices(observation: ClvObservation): boolean {
	return (
		impliedProbability(observation.oddsTaken) !== null &&
		impliedProbability(observation.oddsClose) !== null
	);
}

/**
 * Log closing-line value for one pick: log(oddsTaken / oddsClose).
 * Positive means the taken price was better than the closing price.
 */
export function logClv(observation: ClvObservation): number | null {
	if (
		!validPrices(observation) ||
		typeof observation.oddsTaken !== "number" ||
		typeof observation.oddsClose !== "number"
	) {
		return null;
	}
	return Math.log(observation.oddsTaken / observation.oddsClose);
}

/**
 * Closing minus taken implied probability. Positive means the taken price was
 * better than the closing price.
 */
export function impliedProbabilityClv(
	observation: ClvObservation,
): number | null {
	const taken = impliedProbability(observation.oddsTaken);
	const close = impliedProbability(observation.oddsClose);
	if (taken === null || close === null) {
		return null;
	}
	return close - taken;
}

/** Mean log CLV. Returns null for an empty or incomplete set of observations. */
export function meanLogClv(
	observations: readonly ClvObservation[],
): number | null {
	if (observations.length === 0) {
		return null;
	}

	let total = 0;
	for (const observation of observations) {
		const value = logClv(observation);
		if (value === null) {
			return null;
		}
		total += value;
	}
	return total / observations.length;
}

/**
 * Mean implied-probability CLV. Returns null for an empty or incomplete set.
 */
export function meanImpliedProbabilityClv(
	observations: readonly ClvObservation[],
): number | null {
	if (observations.length === 0) {
		return null;
	}

	let total = 0;
	for (const observation of observations) {
		const value = impliedProbabilityClv(observation);
		if (value === null) {
			return null;
		}
		total += value;
	}
	return total / observations.length;
}
