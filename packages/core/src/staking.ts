export const DEFAULT_PAPER_BANKROLL_UNITS = 100;
export const DEFAULT_PAPER_STAKE_UNITS = 1;

export interface PaperSettlementInput {
	stakeUnits: number;
	decimalOdds: number;
	won: boolean;
	withholdingTaxRate?: number;
}

function validStake(value: number): boolean {
	return Number.isFinite(value) && value > 0;
}

function validTaxRate(value: number): boolean {
	return Number.isFinite(value) && value >= 0 && value <= 1;
}

/**
 * Fixed stake per pick: normally one unit. If the remaining bankroll cannot
 * cover the unit, no stake is returned rather than silently sizing it down.
 */
export function flatStakeUnits(
	bankrollUnits: number,
	stakeUnits = DEFAULT_PAPER_STAKE_UNITS,
): number | null {
	if (
		!Number.isFinite(bankrollUnits) ||
		bankrollUnits < 0 ||
		!validStake(stakeUnits)
	) {
		return null;
	}
	return bankrollUnits >= stakeUnits ? stakeUnits : 0;
}

/**
 * Profit or loss in paper units for one settled flat-stake pick. A win returns
 * the stake separately; tax applies only to the profit portion.
 */
export function paperProfitUnits(input: PaperSettlementInput): number | null {
	const withholdingTaxRate = input.withholdingTaxRate ?? 0;
	if (
		!validStake(input.stakeUnits) ||
		!Number.isFinite(input.decimalOdds) ||
		input.decimalOdds <= 1 ||
		!validTaxRate(withholdingTaxRate)
	) {
		return null;
	}

	if (!input.won) {
		return -input.stakeUnits;
	}
	return input.stakeUnits * (input.decimalOdds - 1) * (1 - withholdingTaxRate);
}

/** Bankroll after one settled paper pick. The stake must be fully covered. */
export function paperBankrollAfterUnits(
	bankrollUnits: number,
	input: PaperSettlementInput,
): number | null {
	if (
		!Number.isFinite(bankrollUnits) ||
		bankrollUnits < input.stakeUnits ||
		input.stakeUnits <= 0
	) {
		return null;
	}

	const profit = paperProfitUnits(input);
	if (profit === null) {
		return null;
	}
	return bankrollUnits + profit;
}
