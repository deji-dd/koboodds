import { noVigProbabilities } from "@koboodds/core";

import type { OddsApiBookmaker, OddsApiEvent } from "../odds/the-odds-api";

export const SHARP_BOOKMAKER_KEY = "betfair_ex_uk";
export const OUTCOME_SELECTIONS = ["home", "draw", "away"] as const;
export type OutcomeSelection = (typeof OUTCOME_SELECTIONS)[number];

export interface BestOffer {
	price: number;
	bookmakerKey: string;
	bookmakerTitle: string;
}

export interface ValueAlert {
	eventId: string;
	commenceTime: string;
	homeTeam: string;
	awayTeam: string;
	selection: OutcomeSelection;
	selectionLabel: string;
	marketFavouriteLabel: string;
	marketFavouriteProbability: number;
	fairProbability: number;
	minimumOdds: number;
	bestPrice: number;
	bookmakerKey: string;
	bookmakerTitle: string;
	expectedValue: number;
}

function selectionForName(
	event: OddsApiEvent,
	outcomeName: string,
): OutcomeSelection | null {
	const name = outcomeName.trim().toLowerCase();
	if (name === "draw") {
		return "draw";
	}
	if (name === event.home_team.trim().toLowerCase()) {
		return "home";
	}
	if (name === event.away_team.trim().toLowerCase()) {
		return "away";
	}
	return null;
}

function oneXTwoPrices(
	event: OddsApiEvent,
	bookmaker: OddsApiBookmaker,
): [number, number, number] | null {
	const market = bookmaker.markets.find((candidate) => candidate.key === "h2h");
	if (market === undefined) {
		return null;
	}
	const prices: Array<number | null> = [null, null, null];
	for (const outcome of market.outcomes) {
		const selection = selectionForName(event, outcome.name);
		if (selection === null) {
			continue;
		}
		const index = OUTCOME_SELECTIONS.indexOf(selection);
		if (
			typeof outcome.price !== "number" ||
			!Number.isFinite(outcome.price) ||
			outcome.price <= 1
		) {
			return null;
		}
		prices[index] = outcome.price;
	}
	if (prices.some((price) => price === null)) {
		return null;
	}
	return prices as [number, number, number];
}

/**
 * Find at most one value alert per upcoming EPL match.
 *
 * Fair probability: proportional no-vig probabilities from the Betfair
 * Exchange (`betfair_ex_uk`) pre-match h2h market.
 * Best price: the highest complete three-way h2h price from every other
 * bookmaker returned in the same snapshot.
 * The pick is the largest expected-value outcome only if q * price > 1.
 */
export function findValueAlerts(
	events: readonly OddsApiEvent[],
	nowMs: number = Date.now(),
): ValueAlert[] {
	const alerts: ValueAlert[] = [];
	for (const event of events) {
		const commenceMs = Date.parse(event.commence_time);
		if (!Number.isFinite(commenceMs) || commenceMs <= nowMs) {
			continue;
		}
		const sharp = event.bookmakers.find(
			(bookmaker) => bookmaker.key === SHARP_BOOKMAKER_KEY,
		);
		if (sharp === undefined) {
			continue;
		}
		const sharpPrices = oneXTwoPrices(event, sharp);
		if (sharpPrices === null) {
			continue;
		}
		const fair = noVigProbabilities(sharpPrices);
		if (fair === null || fair.length !== 3) {
			continue;
		}

		const best: Array<BestOffer | null> = [null, null, null];
		for (const bookmaker of event.bookmakers) {
			if (bookmaker.key === SHARP_BOOKMAKER_KEY) {
				continue;
			}
			const prices = oneXTwoPrices(event, bookmaker);
			if (prices === null) {
				continue;
			}
			for (let index = 0; index < 3; index += 1) {
				const current = best[index];
				const price = prices[index]!;
				if (
					current === null ||
					current === undefined ||
					price > current.price
				) {
					best[index] = {
						price,
						bookmakerKey: bookmaker.key,
						bookmakerTitle: bookmaker.title,
					};
				}
			}
		}
		if (best.some((offer) => offer === null)) {
			continue;
		}
		let selectionIndex = -1;
		let bestExpectedValue = Number.NEGATIVE_INFINITY;
		let bestFairProbability = Number.NEGATIVE_INFINITY;
		for (let index = 0; index < 3; index += 1) {
			const expectedValue = fair[index]! * best[index]!.price;
			if (
				expectedValue > bestExpectedValue ||
				(expectedValue === bestExpectedValue &&
					fair[index]! > bestFairProbability)
			) {
				selectionIndex = index;
				bestExpectedValue = expectedValue;
				bestFairProbability = fair[index]!;
			}
		}
		if (selectionIndex < 0 || bestExpectedValue <= 1) {
			continue;
		}
		const selection = OUTCOME_SELECTIONS[selectionIndex]!;
		const selectionLabel =
			selection === "draw"
				? "Draw"
				: selection === "home"
					? `${event.home_team} to win`
					: `${event.away_team} to win`;
		let favouriteIndex = 0;
		for (let index = 1; index < 3; index += 1) {
			if (fair[index]! > fair[favouriteIndex]!) {
				favouriteIndex = index;
			}
		}
		const favouriteSelection = OUTCOME_SELECTIONS[favouriteIndex]!;
		const marketFavouriteLabel =
			favouriteSelection === "draw"
				? "Draw"
				: favouriteSelection === "home"
					? event.home_team
					: event.away_team;
		const fairProbability = fair[selectionIndex]!;
		alerts.push({
			eventId: event.id,
			commenceTime: event.commence_time,
			homeTeam: event.home_team,
			awayTeam: event.away_team,
			selection,
			selectionLabel,
			marketFavouriteLabel,
			marketFavouriteProbability: fair[favouriteIndex]!,
			fairProbability,
			minimumOdds: 1 / fairProbability,
			bestPrice: best[selectionIndex]!.price,
			bookmakerKey: best[selectionIndex]!.bookmakerKey,
			bookmakerTitle: best[selectionIndex]!.bookmakerTitle,
			expectedValue: bestExpectedValue - 1,
		});
	}
	return alerts.sort(
		(left, right) =>
			left.commenceTime.localeCompare(right.commenceTime) ||
			left.eventId.localeCompare(right.eventId),
	);
}
