import { describe, expect, it } from 'vitest';
import { blendAt, frameIndexAt, outdatedSince, radarOutlook } from './radar.ts';
import type { RadarFrame } from './types.ts';

const MINUTE = 60_000;
/** One frame every five minutes, the first three are measured. */
const framesWith = (rates: number[]): RadarFrame[] =>
	rates.map((rate, i) => ({
		time: i * 5 * MINUTE,
		forecast: i > 2,
		rate,
		grid: new Uint16Array()
	}));

describe('radarOutlook', () => {
	const now = 11 * MINUTE;

	it('finds the start of precipitation and ignores what is over', () => {
		expect(radarOutlook(framesWith([3, 0, 0, 0.12, 0.4, 0]), now)).toEqual({
			wet: false,
			until: 20 * MINUTE,
			complete: false
		});
	});

	it('finds the end of precipitation', () => {
		expect(radarOutlook(framesWith([0, 0, 1, 1, 0]), now)).toEqual({
			wet: true,
			until: 20 * MINUTE,
			complete: false
		});
	});

	it('promises nothing beyond the last frame', () => {
		expect(radarOutlook(framesWith([1, 0, 0, 0, 0]), now)).toEqual({
			wet: false,
			until: 20 * MINUTE,
			complete: true
		});
	});
});

describe('frames', () => {
	const frames = framesWith([0, 0, 0, 0]);

	it('are found by time', () => {
		expect(frameIndexAt(frames, 7 * MINUTE)).toBe(1);
		expect(frameIndexAt(frames, 8 * MINUTE)).toBe(2);
		expect(frameIndexAt(frames, 999 * MINUTE)).toBe(3);
	});

	it('blend into each other and stop at both ends', () => {
		expect(blendAt(frames, 6 * MINUTE)).toEqual({ from: 1, to: 2, weight: 0.2 });
		expect(blendAt(frames, -MINUTE)).toEqual({ from: 0, to: 0, weight: 0 });
		expect(blendAt(frames, 15 * MINUTE)).toEqual({ from: 3, to: 3, weight: 0 });
	});

	it('are outdated if the last measurement is too old', () => {
		expect(outdatedSince(frames, 25 * MINUTE)).toBeNull();
		expect(outdatedSince(frames, 31 * MINUTE)).toBe(10 * MINUTE);
	});
});
