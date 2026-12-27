export type OptionalDecimalOdds = number | null | undefined;

function hasValidOdds(decimalOdds: OptionalDecimalOdds): decimalOdds is number {
	return (
		typeof decimalOdds === "number" &&
		Number.isFinite(decimalOdds) &&
		decimalOdds > 1
	);
}

function isProbability(value: number): boolean {
	return Number.isFinite(value) && value >= 0 && value <= 1;
}

function isTaxRate(value: number): boolean {
	return Number.isFinite(value) && value >= 0 && value <= 1;
}

/** Returns null when the price is missing or cannot be a decimal price. */
export function impliedProbability(
	decimalOdds: OptionalDecimalOdds,
): number | null {
	if (!hasValidOdds(decimalOdds)) {
		return null;
	}
	return 1 / decimalOdds;
}

/** Sum of implied probabilities minus one. Returns null if any price is invalid. */
export function bookMargin(
	odds: readonly OptionalDecimalOdds[],
): number | null {
	if (odds.length === 0) {
		return null;
	}

	let total = 0;
	for (const decimalOdds of odds) {
		const probability = impliedProbability(decimalOdds);
		if (probability === null) {
			return null;
		}
		total += probability;
	}
	return total - 1;
}

/**
 * Proportional no-vig probabilities. Works for two-way or three-way markets.
 * Returns null if the market is incomplete or has no implied probability mass.
 */
export function noVigProbabilities(
	odds: readonly OptionalDecimalOdds[],
): number[] | null {
	if (odds.length === 0) {
		return null;
	}

	const probabilities: number[] = [];
	let total = 0;
	for (const decimalOdds of odds) {
		const probability = impliedProbability(decimalOdds);
		if (probability === null) {
			return null;
		}
		probabilities.push(probability);
		total += probability;
	}

	if (!Number.isFinite(total) || total <= 0) {
		return null;
	}
	return probabilities.map((probability) => probability / total);
}

/** Probability-point difference: model probability minus fair probability. */
export function edge(
	modelProbability: number,
	fairProbability: number,
): number | null {
	if (!isProbability(modelProbability) || !isProbability(fairProbability)) {
		return null;
	}
	return modelProbability - fairProbability;
}

/**
 * Expected value per 1 unit staked at decimal odds, with tax applied to profit.
 * `withholdingTaxRate` is a fraction (for example 0.05 for 5%).
 */
export function expectedValue(
	modelProbability: number,
	decimalOdds: number,
	withholdingTaxRate = 0,
): number | null {
	if (
		!isProbability(modelProbability) ||
		!hasValidOdds(decimalOdds) ||
		!isTaxRate(withholdingTaxRate)
	) {
		return null;
	}
	return (
		modelProbability * (1 + (decimalOdds - 1) * (1 - withholdingTaxRate)) - 1
	);
}
