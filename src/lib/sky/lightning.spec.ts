import { describe, expect, it } from 'vitest';
import { Lightning } from './lightning.ts';

const FRAME = 1 / 60;

/** The same numbers in every run, evenly spread between 0 and 1. */
function repeatable(seed: number): () => number {
	let state = seed;
	return () => (state = (state * 16_807) % 2_147_483_647) / 2_147_483_647;
}

/** Brightness of the sky in every frame. */
function record(lightning: Lightning, seconds: number, storm = 1): number[] {
	return Array.from({ length: seconds / FRAME }, () => {
		lightning.update(FRAME, storm);
		return lightning.flash[0] + lightning.flash[1];
	});
}

/** Moments at which the brightness stops rising. */
const peaks = (brightness: number[]): number[] =>
	brightness.flatMap((value, i) =>
		value > (brightness[i - 1] ?? 0) && value >= (brightness[i + 1] ?? 0) ? [i * FRAME] : []
	);

describe('Lightning', () => {
	it('stays far below the three flashes per second that can cause seizures', () => {
		const times = peaks(record(new Lightning(repeatable(7)), 1800));
		expect(times.length).toBeGreaterThan(200);
		for (const time of times) {
			// A little less than four seconds, because the peak of a stroke follows its start.
			const flashes = times.filter((other) => other >= time && other < time + 3.9);
			expect(flashes.length).toBeLessThanOrEqual(2);
		}
	});

	it('goes dark between two lightnings', () => {
		const brightness = record(new Lightning(repeatable(3)), 60);
		expect(Math.max(...brightness)).toBeGreaterThan(0.3);
		expect(brightness.filter((value) => value < 0.01).length).toBeGreaterThan(40 / FRAME);
	});

	it('only strikes in a thunderstorm', () => {
		expect(Math.max(...record(new Lightning(repeatable(5)), 60, 0))).toBe(0);
	});

	it('ends at once when the sky is paused', () => {
		const lightning = new Lightning(repeatable(5));
		while (!lightning.update(FRAME, 1));
		lightning.update(FRAME, 1);
		expect(lightning.flash[0]).toBeGreaterThan(0);
		lightning.stop();
		expect(lightning.flash).toEqual([0, 0]);
		lightning.update(FRAME, 1);
		expect(lightning.flash).toEqual([0, 0]);
	});
});
