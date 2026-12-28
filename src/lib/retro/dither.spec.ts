import { describe, expect, it } from 'vitest';
import { dither, interlacedRow, threshold } from './dither.ts';

const picture = (color: [number, number, number], size = 8) => ({
	data: new Uint8ClampedArray(
		Array.from({ length: size * size * 4 }, (_, i) => (i % 4 === 3 ? 255 : color[i % 4]))
	),
	width: size,
	height: size
});

describe('dither', () => {
	it('only uses the 216 colours', () => {
		const image = picture([37, 120, 201]);
		dither(image);
		expect([...image.data].every((value) => value % 51 === 0)).toBe(true);
	});

	it('keeps the brightness on average', () => {
		const image = picture([90, 90, 90]);
		dither(image);
		const values = [...image.data].filter((_, i) => i % 4 === 0);
		expect(new Set(values)).toEqual(new Set([51, 102]));
		expect(values.reduce((sum, value) => sum + value, 0) / values.length).toBeCloseTo(90, -1);
	});

	it('leaves black, white and the opacity alone', () => {
		for (const value of [0, 255]) {
			const image = picture([value, value, value]);
			const before = [...image.data];
			dither(image);
			expect([...image.data]).toEqual(before);
		}
	});

	it('spreads the thresholds evenly and repeats them', () => {
		const all = Array.from({ length: 64 }, (_, i) => threshold(i % 8, Math.floor(i / 8)));
		expect(new Set(all).size).toBe(64);
		expect(threshold(9, 17)).toBe(threshold(1, 1));
	});
});

describe('interlacedRow', () => {
	it('shows nothing below the first pass', () => {
		expect(interlacedRow(10, 100, 0.05)).toBe(8);
		expect(interlacedRow(90, 100, 0.05)).toBeNull();
	});

	it('gets finer with every pass', () => {
		expect(interlacedRow(7, 100, 0.27)).toBe(4);
		expect(interlacedRow(95, 100, 0.27)).toBe(88);
		expect(interlacedRow(95, 100, 0.8)).toBe(94);
		expect(interlacedRow(95, 100, 1)).toBe(95);
	});
});
