import {
	type OutcomeProbabilities,
	POISSON_MAX_GOALS,
	type PoissonModel,
	type PoissonTrainingMatch,
} from "./poisson";

/** Fixed, pre-registered rho grid used by the round-2 screen. */
export const DIXON_COLES_RHO_GRID: readonly number[] = Array.from(
	{ length: 61 },
	(_, index) => Number((-0.15 + index * 0.005).toFixed(3)),
);

function expectedRates(
	model: PoissonModel,
	homeTeam: string,
	awayTeam: string,
): { home: number; away: number } {
	const homeAttack = model.attack.get(homeTeam) ?? 0;
	const awayAttack = model.attack.get(awayTeam) ?? 0;
	const homeDefence = model.defence.get(homeTeam) ?? 0;
	const awayDefence = model.defence.get(awayTeam) ?? 0;
	return {
		home: Math.exp(model.mu + model.homeAdvantage + homeAttack + awayDefence),
		away: Math.exp(model.mu + awayAttack + homeDefence),
	};
}

function poissonProbabilities(rate: number, maxGoals: number): number[] {
	const probabilities = [Math.exp(-rate)];
	for (let goals = 1; goals <= maxGoals; goals += 1) {
		probabilities.push(((probabilities[goals - 1] ?? 0) * rate) / goals);
	}
	return probabilities;
}

/**
 * Dixon–Coles tau adjustment for the four low-score cells. All other cells
 * have tau = 1. A non-positive tau is not a valid probability and returns a
 * non-finite value for the caller to reject.
 */
export function dixonColesTau(
	homeGoals: number,
	awayGoals: number,
	homeRate: number,
	awayRate: number,
	rho: number,
): number {
	if (homeGoals === 0 && awayGoals === 0) {
		return 1 - homeRate * awayRate * rho;
	}
	if (homeGoals === 0 && awayGoals === 1) {
		return 1 + homeRate * rho;
	}
	if (homeGoals === 1 && awayGoals === 0) {
		return 1 + awayRate * rho;
	}
	if (homeGoals === 1 && awayGoals === 1) {
		return 1 - rho;
	}
	return 1;
}

/**
 * 1X2 probabilities after the Dixon–Coles low-score adjustment. Returns null
 * if the rho makes any low-score tau non-positive for this fixture.
 */
export function dixonColesOutcomeProbabilities(
	model: PoissonModel,
	homeTeam: string,
	awayTeam: string,
	rho: number,
): OutcomeProbabilities | null {
	if (!Number.isFinite(rho)) {
		return null;
	}
	const rates = expectedRates(model, homeTeam, awayTeam);
	const homeGrid = poissonProbabilities(rates.home, POISSON_MAX_GOALS);
	const awayGrid = poissonProbabilities(rates.away, POISSON_MAX_GOALS);

	let home = 0;
	let draw = 0;
	let away = 0;
	for (let homeGoals = 0; homeGoals <= POISSON_MAX_GOALS; homeGoals += 1) {
		for (let awayGoals = 0; awayGoals <= POISSON_MAX_GOALS; awayGoals += 1) {
			const tau = dixonColesTau(
				homeGoals,
				awayGoals,
				rates.home,
				rates.away,
				rho,
			);
			if (!Number.isFinite(tau) || tau <= 0) {
				return null;
			}
			const probability =
				tau * (homeGrid[homeGoals] ?? 0) * (awayGrid[awayGoals] ?? 0);
			if (homeGoals > awayGoals) {
				home += probability;
			} else if (homeGoals === awayGoals) {
				draw += probability;
			} else {
				away += probability;
			}
		}
	}
	const total = home + draw + away;
	return { home: home / total, draw: draw / total, away: away / total };
}

/**
 * Choose rho from the fixed grid by maximum training log-likelihood of the
 * four low-score cells. Base Poisson terms do not depend on rho, so only the
 * log-tau sum is needed. Ties go to the value closest to zero. Returns 0 when
 * no non-zero rho gives a better valid likelihood.
 */
export function fitDixonColesRho(
	matches: readonly PoissonTrainingMatch[],
	model: PoissonModel,
): number {
	const fixtures = matches.map((match) => ({
		homeGoals: match.homeGoals,
		awayGoals: match.awayGoals,
		...expectedRates(model, match.homeTeam, match.awayTeam),
	}));

	let bestRho = 0;
	let bestLogLikelihood = 0;
	for (const rho of DIXON_COLES_RHO_GRID) {
		if (rho === 0) {
			continue;
		}
		let logLikelihood = 0;
		let valid = true;
		for (const fixture of fixtures) {
			const tau = dixonColesTau(
				fixture.homeGoals,
				fixture.awayGoals,
				fixture.home,
				fixture.away,
				rho,
			);
			if (!Number.isFinite(tau) || tau <= 0) {
				valid = false;
				break;
			}
			if (tau !== 1) {
				logLikelihood += Math.log(tau);
			}
		}
		if (
			valid &&
			(logLikelihood > bestLogLikelihood ||
				(logLikelihood === bestLogLikelihood &&
					Math.abs(rho) < Math.abs(bestRho)))
		) {
			bestRho = rho;
			bestLogLikelihood = logLikelihood;
		}
	}
	return bestRho;
}
