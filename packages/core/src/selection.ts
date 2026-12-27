import type { OutcomeProbabilities } from "./models/poisson";

export const ONE_X_TWO_OUTCOMES = ["home", "draw", "away"] as const;
export type OneX2Outcome = (typeof ONE_X_TWO_OUTCOMES)[number];

export interface EdgePick {
	selection: OneX2Outcome;
	edge: number;
	modelProbability: number;
	marketProbability: number;
}

/**
 * Pick the outcome with the largest positive model-minus-market edge.
 * Ties break by higher model probability, then home, draw, away.
 */
export function selectMaximumEdgePick(
	model: OutcomeProbabilities,
	marketNoVig: OutcomeProbabilities,
): EdgePick | null {
	let best: EdgePick | null = null;

	for (const selection of ONE_X_TWO_OUTCOMES) {
		const modelProbability = model[selection];
		const marketProbability = marketNoVig[selection];
		if (
			!Number.isFinite(modelProbability) ||
			!Number.isFinite(marketProbability)
		) {
			return null;
		}
		const edge = modelProbability - marketProbability;
		if (
			best === null ||
			edge > best.edge ||
			(edge === best.edge && modelProbability > best.modelProbability)
		) {
			best = {
				selection,
				edge,
				modelProbability,
				marketProbability,
			};
		}
	}

	return best !== null && best.edge > 0 ? best : null;
}
