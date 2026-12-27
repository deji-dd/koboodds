import { describe, expect, test } from "bun:test";

import {
	DEFAULT_PAPER_BANKROLL_UNITS,
	DEFAULT_PAPER_STAKE_UNITS,
	flatStakeUnits,
	paperBankrollAfterUnits,
	paperProfitUnits,
} from "./staking";

describe("flat paper staking", () => {
	test("uses the agreed starting bankroll and stake defaults", () => {
		expect(DEFAULT_PAPER_BANKROLL_UNITS).toBe(100);
		expect(DEFAULT_PAPER_STAKE_UNITS).toBe(1);
	});

	test("stakes one unit when the bankroll can cover it", () => {
		expect(flatStakeUnits(100)).toBe(1);
		expect(flatStakeUnits(100, 2.5)).toBe(2.5);
	});

	test("does not partially size a stake the bankroll cannot cover", () => {
		expect(flatStakeUnits(0.5)).toBe(0);
		expect(flatStakeUnits(0)).toBe(0);
	});

	test("rejects invalid bankrolls and stakes", () => {
		expect(flatStakeUnits(-1)).toBeNull();
		expect(flatStakeUnits(100, 0)).toBeNull();
		expect(flatStakeUnits(Number.NaN)).toBeNull();
	});
});

describe("paperProfitUnits", () => {
	test("returns profit on a win and minus the stake on a loss", () => {
		expect(
			paperProfitUnits({
				stakeUnits: 1,
				decimalOdds: 2,
				won: true,
			}),
		).toBeCloseTo(1, 12);
		expect(
			paperProfitUnits({
				stakeUnits: 1,
				decimalOdds: 2,
				won: false,
			}),
		).toBeCloseTo(-1, 12);
	});

	test("applies withholding tax only to winning profit", () => {
		expect(
			paperProfitUnits({
				stakeUnits: 1,
				decimalOdds: 2,
				won: true,
				withholdingTaxRate: 0.05,
			}),
		).toBeCloseTo(0.95, 12);
		expect(
			paperProfitUnits({
				stakeUnits: 1,
				decimalOdds: 2,
				won: false,
				withholdingTaxRate: 0.05,
			}),
		).toBeCloseTo(-1, 12);
	});

	test("handles a win at full tax and rejects invalid inputs", () => {
		expect(
			paperProfitUnits({
				stakeUnits: 1,
				decimalOdds: 3,
				won: true,
				withholdingTaxRate: 1,
			}),
		).toBeCloseTo(0, 12);
		expect(
			paperProfitUnits({
				stakeUnits: 0,
				decimalOdds: 2,
				won: true,
			}),
		).toBeNull();
		expect(
			paperProfitUnits({
				stakeUnits: 1,
				decimalOdds: 1,
				won: true,
			}),
		).toBeNull();
		expect(
			paperProfitUnits({
				stakeUnits: 1,
				decimalOdds: 2,
				won: true,
				withholdingTaxRate: 1.1,
			}),
		).toBeNull();
	});
});

describe("paperBankrollAfterUnits", () => {
	test("adds winning profit and subtracts losing stakes", () => {
		expect(
			paperBankrollAfterUnits(100, {
				stakeUnits: 1,
				decimalOdds: 2.5,
				won: true,
			}),
		).toBeCloseTo(101.5, 12);
		expect(
			paperBankrollAfterUnits(100, {
				stakeUnits: 1,
				decimalOdds: 2.5,
				won: true,
				withholdingTaxRate: 0.05,
			}),
		).toBeCloseTo(101.425, 12);
		expect(
			paperBankrollAfterUnits(100, {
				stakeUnits: 1,
				decimalOdds: 2.5,
				won: false,
			}),
		).toBeCloseTo(99, 12);
	});

	test("returns null when the bankroll cannot cover the stake", () => {
		expect(
			paperBankrollAfterUnits(0.5, {
				stakeUnits: 1,
				decimalOdds: 2,
				won: true,
			}),
		).toBeNull();
	});

	test("returns null for invalid numbers", () => {
		expect(
			paperBankrollAfterUnits(Number.NaN, {
				stakeUnits: 1,
				decimalOdds: 2,
				won: true,
			}),
		).toBeNull();
		expect(
			paperBankrollAfterUnits(100, {
				stakeUnits: 1,
				decimalOdds: 2,
				won: true,
				withholdingTaxRate: -0.1,
			}),
		).toBeNull();
	});
});
