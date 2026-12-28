/** One lightning inside the clouds. Points are on the screen, from (0, 0) to (1, 1). */
export interface Strike {
	from: [number, number];
	via: [number, number];
	to: [number, number];
}

/** Brightness of the two strokes of a lightning, from 0 to about 1. */
export type Flash = [number, number];

/** Seconds a stroke needs to reach most of its brightness, and to lose it again. */
const RISE = 0.035;
const DECAY = 0.17;
/** Strokes are over after this time. */
const STROKE_LENGTH = 1.2;
/** Seconds of rest after a lightning. The actual rest is random. */
const MIN_REST = 4;
const MAX_REST = 11;

/**
 * Decides when lightning strikes and how bright it is at every moment.
 *
 * Bright flashes can cause seizures. WCAG 2.3.1 allows three per second, this never shows more than
 * two in four seconds. Change it only with the test next to it.
 */
export class Lightning {
	flash: Flash = [0, 0];
	readonly #random: () => number;
	#untilNext = 1.5;
	/** Seconds since the first stroke. */
	#age = Infinity;
	#delay = 0;
	#strength: Flash = [0, 0];

	constructor(random: () => number = Math.random) {
		this.#random = random;
	}

	/** Moves on in time. Returns a new lightning in the moment it strikes. */
	update(seconds: number, storm: number): Strike | null {
		this.#age += seconds;
		this.#untilNext -= seconds;
		let strike: Strike | null = null;
		if (this.#untilNext <= 0 && storm > 0.5) strike = this.#strike();
		this.flash = [
			storm * this.#strength[0] * stroke(this.#age),
			storm * this.#strength[1] * stroke(this.#age - this.#delay)
		];
		return strike;
	}

	/** Ends the current lightning, for example because the sky stands still. */
	stop(): void {
		this.#age = Infinity;
		this.flash = [0, 0];
	}

	#strike(): Strike {
		const between = (min: number, max: number) => min + (max - min) * this.#random();
		this.#age = 0;
		this.#untilNext = between(MIN_REST, MAX_REST);
		this.#delay = between(0.18, 0.4);
		// Most are far away and faint, a few are bright.
		const strength = 0.35 + 0.65 * this.#random() ** 1.5;
		this.#strength = [strength, this.#random() < 0.65 ? strength * between(0.5, 1) : 0];
		// The text covers the left, so most of it happens on the right.
		const x = between(0.42, 0.95);
		const y = between(0.5, 0.82);
		const side = x > 0.7 ? -1 : 1;
		return {
			from: [x, y],
			via: [x + side * between(0.06, 0.14), y + between(-0.1, 0.06)],
			to: [x + side * between(0.18, 0.34), y + between(-0.12, 0.1)]
		};
	}
}

const stroke = (age: number): number =>
	age < 0 || age > STROKE_LENGTH ? 0 : (1 - Math.exp(-age / RISE)) * Math.exp(-age / DECAY) * 1.6;
