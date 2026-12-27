export interface BootstrapMeanResult {
	mean: number;
	lower: number;
	upper: number;
	resamples: number;
}

export interface BootstrapOptions {
	resamples?: number;
	confidence?: number;
	seed?: number;
}

const DEFAULT_RESAMPLES = 10_000;
const DEFAULT_CONFIDENCE = 0.95;
const DEFAULT_SEED = 20261218;

function mulberry32(seed: number): () => number {
	let state = seed >>> 0;
	return () => {
		state = (state + 0x6d2b79f5) >>> 0;
		let value = state;
		value = Math.imul(value ^ (value >>> 15), value | 1);
		value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
		return ((value ^ (value >>> 14)) >>> 0) / 4_294_967_296;
	};
}

function percentile(sorted: readonly number[], probability: number): number {
	if (sorted.length === 1) {
		return sorted[0] ?? 0;
	}
	const position = (sorted.length - 1) * probability;
	const lowerIndex = Math.floor(position);
	const upperIndex = Math.ceil(position);
	const lower = sorted[lowerIndex] ?? 0;
	const upper = sorted[upperIndex] ?? lower;
	return lower + (upper - lower) * (position - lowerIndex);
}

interface BootstrapMeanSamples {
	mean: number;
	sortedMeans: number[];
	resamples: number;
}

function bootstrapMeanSamples(
	values: readonly number[],
	options: BootstrapOptions,
): BootstrapMeanSamples | null {
	if (values.length === 0) {
		return null;
	}
	if (values.some((value) => !Number.isFinite(value))) {
		throw new Error("Bootstrap values must be finite numbers");
	}

	const resamples = options.resamples ?? DEFAULT_RESAMPLES;
	const confidence = options.confidence ?? DEFAULT_CONFIDENCE;
	const seed = options.seed ?? DEFAULT_SEED;
	if (!Number.isInteger(resamples) || resamples <= 0) {
		throw new Error("Bootstrap resamples must be a positive integer");
	}
	if (!Number.isFinite(confidence) || confidence <= 0 || confidence >= 1) {
		throw new Error("Bootstrap confidence must be between zero and one");
	}

	const random = mulberry32(seed);
	const sortedMeans: number[] = [];
	for (let resample = 0; resample < resamples; resample += 1) {
		let sum = 0;
		for (let index = 0; index < values.length; index += 1) {
			const sampledIndex = Math.floor(random() * values.length);
			sum += values[sampledIndex] ?? 0;
		}
		sortedMeans.push(sum / values.length);
	}
	sortedMeans.sort((left, right) => left - right);
	return {
		mean: values.reduce((sum, value) => sum + value, 0) / values.length,
		sortedMeans,
		resamples,
	};
}

/**
 * Percentile bootstrap confidence interval for the arithmetic mean.
 * Resamples are drawn with replacement using a deterministic PRNG.
 */
export function bootstrapMeanConfidenceInterval(
	values: readonly number[],
	options: BootstrapOptions = {},
): BootstrapMeanResult | null {
	const sample = bootstrapMeanSamples(values, options);
	if (sample === null) {
		return null;
	}
	const confidence = options.confidence ?? DEFAULT_CONFIDENCE;
	const alpha = (1 - confidence) / 2;
	return {
		mean: sample.mean,
		lower: percentile(sample.sortedMeans, alpha),
		upper: percentile(sample.sortedMeans, 1 - alpha),
		resamples: sample.resamples,
	};
}

export interface BootstrapMeanInference extends BootstrapMeanResult {
	/** One-sided bootstrap p-value for H0: mean <= 0 against H1: mean > 0. */
	oneSidedPValue: number;
}

/**
 * Percentile bootstrap inference for a mean. The one-sided p-value is the
 * fraction of resampled means at or below zero, with a +1 correction so that
 * it is never exactly zero or one.
 */
export function bootstrapMeanInference(
	values: readonly number[],
	options: BootstrapOptions = {},
): BootstrapMeanInference | null {
	const sample = bootstrapMeanSamples(values, options);
	if (sample === null) {
		return null;
	}
	const confidence = options.confidence ?? DEFAULT_CONFIDENCE;
	const alpha = (1 - confidence) / 2;

	let low = 0;
	let high = sample.sortedMeans.length;
	while (low < high) {
		const middle = Math.floor((low + high) / 2);
		if ((sample.sortedMeans[middle] ?? 0) <= 0) {
			low = middle + 1;
		} else {
			high = middle;
		}
	}

	return {
		mean: sample.mean,
		lower: percentile(sample.sortedMeans, alpha),
		upper: percentile(sample.sortedMeans, 1 - alpha),
		resamples: sample.resamples,
		oneSidedPValue: (low + 1) / (sample.resamples + 1),
	};
}

/**
 * Holm–Bonferroni adjusted p-values, returned in the input order.
 * Controls the family-wise error rate without assuming independence.
 */
export function holmBonferroniAdjust(pValues: readonly number[]): number[] {
	for (const pValue of pValues) {
		if (!Number.isFinite(pValue) || pValue < 0 || pValue > 1) {
			throw new Error("Holm p-values must be finite and between zero and one");
		}
	}
	const ordered = pValues
		.map((pValue, index) => ({ index, pValue }))
		.sort(
			(left, right) => left.pValue - right.pValue || left.index - right.index,
		);
	const adjusted = new Array<number>(pValues.length).fill(0);
	let runningMaximum = 0;
	for (let rank = 0; rank < ordered.length; rank += 1) {
		const entry = ordered[rank]!;
		runningMaximum = Math.max(
			runningMaximum,
			entry.pValue * (ordered.length - rank),
		);
		adjusted[entry.index] = Math.min(1, runningMaximum);
	}
	return adjusted;
}
