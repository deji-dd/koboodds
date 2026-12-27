export interface PoissonTrainingMatch {
	homeTeam: string;
	awayTeam: string;
	homeGoals: number;
	awayGoals: number;
	/** Optional positive likelihood weight; omitted means one. */
	weight?: number;
}

export interface OutcomeProbabilities {
	home: number;
	draw: number;
	away: number;
}

export interface PoissonModel {
	mu: number;
	homeAdvantage: number;
	attack: ReadonlyMap<string, number>;
	defence: ReadonlyMap<string, number>;
	iterations: number;
}

export const POISSON_PRIORS = {
	teamStandardDeviation: 0.35,
	muMean: Math.log(1.3),
	muStandardDeviation: 0.5,
	homeAdvantageMean: Math.log(1.25),
	homeAdvantageStandardDeviation: 0.25,
} as const;

export const POISSON_MAX_GOALS = 20;

const MAX_ITERATIONS = 100;
const CONVERGENCE_TOLERANCE = 1e-8;

function validateMatch(match: PoissonTrainingMatch): void {
	if (
		!Number.isInteger(match.homeGoals) ||
		!Number.isInteger(match.awayGoals) ||
		match.homeGoals < 0 ||
		match.awayGoals < 0
	) {
		throw new Error("Poisson goals must be non-negative integers");
	}
	if (!match.homeTeam || !match.awayTeam) {
		throw new Error("Poisson teams must be non-empty");
	}
	const weight = match.weight ?? 1;
	if (!Number.isFinite(weight) || weight <= 0) {
		throw new Error("Poisson match weight must be positive and finite");
	}
}

function addOuter(
	hessian: number[][],
	indices: readonly number[],
	weight: number,
): void {
	for (const row of indices) {
		for (const column of indices) {
			const current = hessian[row]?.[column];
			if (current === undefined) {
				throw new Error("Poisson Hessian index out of range");
			}
			hessian[row]![column] = current + weight;
		}
	}
}

function addGradient(
	gradient: number[],
	indices: readonly number[],
	residual: number,
): void {
	for (const index of indices) {
		const current = gradient[index];
		if (current === undefined) {
			throw new Error("Poisson gradient index out of range");
		}
		gradient[index] = current + residual;
	}
}

function solveLinearSystem(
	matrix: number[][],
	rightHandSide: number[],
): number[] {
	const size = rightHandSide.length;
	const augmented = matrix.map((row, index) => [
		...row,
		rightHandSide[index] ?? 0,
	]);

	for (let column = 0; column < size; column += 1) {
		let pivot = column;
		for (let row = column + 1; row < size; row += 1) {
			if (
				Math.abs(augmented[row]?.[column] ?? 0) >
				Math.abs(augmented[pivot]?.[column] ?? 0)
			) {
				pivot = row;
			}
		}
		if (Math.abs(augmented[pivot]?.[column] ?? 0) < 1e-12) {
			throw new Error("Poisson Hessian is singular");
		}
		if (pivot !== column) {
			const temporary = augmented[column]!;
			augmented[column] = augmented[pivot]!;
			augmented[pivot] = temporary;
		}

		const pivotRow = augmented[column]!;
		for (let row = column + 1; row < size; row += 1) {
			const rowValues = augmented[row]!;
			const factor = (rowValues[column] ?? 0) / (pivotRow[column] ?? 1);
			if (factor === 0) {
				continue;
			}
			for (let entry = column; entry <= size; entry += 1) {
				rowValues[entry] =
					(rowValues[entry] ?? 0) - factor * (pivotRow[entry] ?? 0);
			}
		}
	}

	const solution = new Array<number>(size).fill(0);
	for (let row = size - 1; row >= 0; row -= 1) {
		const rowValues = augmented[row]!;
		let value = rowValues[size] ?? 0;
		for (let column = row + 1; column < size; column += 1) {
			value -= (rowValues[column] ?? 0) * (solution[column] ?? 0);
		}
		const diagonal = rowValues[row] ?? 0;
		if (Math.abs(diagonal) < 1e-12) {
			throw new Error("Poisson Hessian is singular");
		}
		solution[row] = value / diagonal;
	}
	return solution;
}

export function fitPoissonModel(
	matches: readonly PoissonTrainingMatch[],
): PoissonModel {
	if (matches.length === 0) {
		throw new Error("Cannot fit a Poisson model without training matches");
	}
	for (const match of matches) {
		validateMatch(match);
	}

	const teams = [
		...new Set(matches.flatMap((match) => [match.homeTeam, match.awayTeam])),
	].sort();
	const teamIndex = new Map(teams.map((team, index) => [team, index]));
	const teamCount = teams.length;
	const parameterCount = 2 + 2 * teamCount;
	const muIndex = 0;
	const homeAdvantageIndex = 1;
	const attackStart = 2;
	const defenceStart = 2 + teamCount;

	const priorMeans = new Array<number>(parameterCount).fill(0);
	const priorPrecision = new Array<number>(parameterCount).fill(
		1 / POISSON_PRIORS.teamStandardDeviation ** 2,
	);
	priorMeans[muIndex] = POISSON_PRIORS.muMean;
	priorMeans[homeAdvantageIndex] = POISSON_PRIORS.homeAdvantageMean;
	priorPrecision[muIndex] = 1 / POISSON_PRIORS.muStandardDeviation ** 2;
	priorPrecision[homeAdvantageIndex] =
		1 / POISSON_PRIORS.homeAdvantageStandardDeviation ** 2;

	const observations = matches.map((match) => {
		const homeIndex = teamIndex.get(match.homeTeam)!;
		const awayIndex = teamIndex.get(match.awayTeam)!;
		return {
			homeGoals: match.homeGoals,
			awayGoals: match.awayGoals,
			weight: match.weight ?? 1,
			homeIndices: [
				muIndex,
				homeAdvantageIndex,
				attackStart + homeIndex,
				defenceStart + awayIndex,
			],
			awayIndices: [muIndex, attackStart + awayIndex, defenceStart + homeIndex],
		};
	});

	const evaluate = (parameters: readonly number[]): number => {
		let value = 0;
		for (const observation of observations) {
			const homeIndices = observation.homeIndices;
			const awayIndices = observation.awayIndices;
			const homeLogRate =
				(parameters[homeIndices[0]!] ?? 0) +
				(parameters[homeIndices[1]!] ?? 0) +
				(parameters[homeIndices[2]!] ?? 0) +
				(parameters[homeIndices[3]!] ?? 0);
			const awayLogRate =
				(parameters[awayIndices[0]!] ?? 0) +
				(parameters[awayIndices[1]!] ?? 0) +
				(parameters[awayIndices[2]!] ?? 0);
			const homeRate = Math.exp(homeLogRate);
			const awayRate = Math.exp(awayLogRate);
			if (!Number.isFinite(homeRate) || !Number.isFinite(awayRate)) {
				return Number.NEGATIVE_INFINITY;
			}
			value +=
				observation.weight *
				(observation.homeGoals * homeLogRate -
					homeRate +
					observation.awayGoals * awayLogRate -
					awayRate);
		}
		for (let index = 0; index < parameterCount; index += 1) {
			const difference = (parameters[index] ?? 0) - (priorMeans[index] ?? 0);
			value -= 0.5 * (priorPrecision[index] ?? 0) * difference * difference;
		}
		return value;
	};

	let parameters = [...priorMeans];
	let currentValue = evaluate(parameters);
	let iterations = 0;

	for (; iterations < MAX_ITERATIONS; iterations += 1) {
		const gradient = new Array<number>(parameterCount).fill(0);
		const hessian = Array.from({ length: parameterCount }, () =>
			new Array<number>(parameterCount).fill(0),
		);

		for (const observation of observations) {
			const homeIndices = observation.homeIndices;
			const awayIndices = observation.awayIndices;
			const homeLogRate =
				(parameters[homeIndices[0]!] ?? 0) +
				(parameters[homeIndices[1]!] ?? 0) +
				(parameters[homeIndices[2]!] ?? 0) +
				(parameters[homeIndices[3]!] ?? 0);
			const awayLogRate =
				(parameters[awayIndices[0]!] ?? 0) +
				(parameters[awayIndices[1]!] ?? 0) +
				(parameters[awayIndices[2]!] ?? 0);
			const homeRate = Math.exp(homeLogRate);
			const awayRate = Math.exp(awayLogRate);
			addGradient(
				gradient,
				homeIndices,
				observation.weight * (observation.homeGoals - homeRate),
			);
			addGradient(
				gradient,
				awayIndices,
				observation.weight * (observation.awayGoals - awayRate),
			);
			addOuter(hessian, homeIndices, observation.weight * homeRate);
			addOuter(hessian, awayIndices, observation.weight * awayRate);
		}

		for (let index = 0; index < parameterCount; index += 1) {
			const precision = priorPrecision[index] ?? 0;
			gradient[index] =
				(gradient[index] ?? 0) -
				precision * ((parameters[index] ?? 0) - (priorMeans[index] ?? 0));
			hessian[index]![index] = (hessian[index]![index] ?? 0) + precision;
		}

		const step = solveLinearSystem(hessian, gradient);
		let stepSize = 1;
		let nextParameters = parameters;
		let nextValue = currentValue;
		for (let halving = 0; halving < 40; halving += 1) {
			nextParameters = parameters.map(
				(value, index) => value + stepSize * (step[index] ?? 0),
			);
			nextValue = evaluate(nextParameters);
			if (nextValue >= currentValue) {
				break;
			}
			stepSize /= 2;
		}
		if (nextValue < currentValue) {
			throw new Error("Poisson fit failed to improve the penalised likelihood");
		}

		const largestChange = Math.max(
			...step.map((value) => stepSize * Math.abs(value)),
		);
		parameters = nextParameters;
		currentValue = nextValue;
		if (largestChange < CONVERGENCE_TOLERANCE) {
			break;
		}
	}

	if (iterations >= MAX_ITERATIONS) {
		throw new Error("Poisson fit did not converge");
	}

	return {
		mu: parameters[muIndex] ?? POISSON_PRIORS.muMean,
		homeAdvantage:
			parameters[homeAdvantageIndex] ?? POISSON_PRIORS.homeAdvantageMean,
		attack: new Map(
			teams.map((team, index) => [team, parameters[attackStart + index] ?? 0]),
		),
		defence: new Map(
			teams.map((team, index) => [team, parameters[defenceStart + index] ?? 0]),
		),
		iterations: iterations + 1,
	};
}

function poissonProbabilities(rate: number, maxGoals: number): number[] {
	const probabilities = [Math.exp(-rate)];
	for (let goals = 1; goals <= maxGoals; goals += 1) {
		probabilities.push(((probabilities[goals - 1] ?? 0) * rate) / goals);
	}
	return probabilities;
}

export function poissonOutcomeProbabilities(
	model: PoissonModel,
	homeTeam: string,
	awayTeam: string,
): OutcomeProbabilities {
	const homeAttack = model.attack.get(homeTeam) ?? 0;
	const awayAttack = model.attack.get(awayTeam) ?? 0;
	const homeDefence = model.defence.get(homeTeam) ?? 0;
	const awayDefence = model.defence.get(awayTeam) ?? 0;
	const homeRate = Math.exp(
		model.mu + model.homeAdvantage + homeAttack + awayDefence,
	);
	const awayRate = Math.exp(model.mu + awayAttack + homeDefence);
	const homeGrid = poissonProbabilities(homeRate, POISSON_MAX_GOALS);
	const awayGrid = poissonProbabilities(awayRate, POISSON_MAX_GOALS);

	let home = 0;
	let draw = 0;
	let away = 0;
	for (let homeGoals = 0; homeGoals <= POISSON_MAX_GOALS; homeGoals += 1) {
		for (let awayGoals = 0; awayGoals <= POISSON_MAX_GOALS; awayGoals += 1) {
			const probability =
				(homeGrid[homeGoals] ?? 0) * (awayGrid[awayGoals] ?? 0);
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
	return {
		home: home / total,
		draw: draw / total,
		away: away / total,
	};
}

/**
 * Model probability that total goals is over or under a fixed line. The line
 * is a half goal (default 2.5), so there is no push outcome. Probabilities are
 * from the same independent-Poisson 0–20 score grid as the 1X2 model.
 */
export function poissonOverUnderProbabilities(
	model: PoissonModel,
	homeTeam: string,
	awayTeam: string,
	line = 2.5,
): { over: number; under: number } {
	const homeAttack = model.attack.get(homeTeam) ?? 0;
	const awayAttack = model.attack.get(awayTeam) ?? 0;
	const homeDefence = model.defence.get(homeTeam) ?? 0;
	const awayDefence = model.defence.get(awayTeam) ?? 0;
	const homeRate = Math.exp(
		model.mu + model.homeAdvantage + homeAttack + awayDefence,
	);
	const awayRate = Math.exp(model.mu + awayAttack + homeDefence);
	const homeGrid = poissonProbabilities(homeRate, POISSON_MAX_GOALS);
	const awayGrid = poissonProbabilities(awayRate, POISSON_MAX_GOALS);

	let over = 0;
	let under = 0;
	for (let homeGoals = 0; homeGoals <= POISSON_MAX_GOALS; homeGoals += 1) {
		for (let awayGoals = 0; awayGoals <= POISSON_MAX_GOALS; awayGoals += 1) {
			const probability =
				(homeGrid[homeGoals] ?? 0) * (awayGrid[awayGoals] ?? 0);
			if (homeGoals + awayGoals > line) {
				over += probability;
			} else {
				under += probability;
			}
		}
	}
	const total = over + under;
	return { over: over / total, under: under / total };
}
