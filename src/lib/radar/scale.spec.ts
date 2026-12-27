import { describe, expect, it } from 'vitest';
import { cssColour, encodeGrid, rateColour, scalePixels, scalePosition } from './scale.ts';

describe('colour scale', () => {
	it('runs from 0 to 1 and stops at the strongest rate', () => {
		expect(scalePosition(0)).toBe(0);
		expect(scalePosition(1)).toBeLessThan(scalePosition(10));
		expect(scalePosition(500)).toBe(1);
	});

	it('leaves dry areas transparent and never hides the strongest rain', () => {
		expect(rateColour(0, false)[3]).toBe(0);
		expect(cssColour(rateColour(2.5, false))).toBe('rgb(23 99 198 / 0.86)');
		expect(rateColour(500, true)).toEqual(rateColour(60, true));
	});

	it('gives the graphics card the same colours as the legend', () => {
		const [position] = encodeGrid(Uint16Array.of(250));
		const pixel = scalePixels(true).slice(position * 4, position * 4 + 3);
		rateColour(2.5, true)
			.slice(0, 3)
			.forEach((channel, i) => expect(Math.abs(pixel[i] - channel)).toBeLessThan(4));
		expect([...encodeGrid(Uint16Array.of(0, 65535))]).toEqual([0, 255]);
	});
});
