import { describe, expect, it } from 'vitest';
import { temperatureColor } from './temperature-color.ts';

describe('temperatureColor', () => {
	it('uses the colours of the scale', () => {
		expect(temperatureColor(2)).toBe('oklch(0.680 0.150 238.0)');
	});

	it('mixes the colours between two steps', () => {
		expect(temperatureColor(5)).toBe('oklch(0.710 0.140 216.5)');
	});

	it('stays at the ends of the scale beyond them', () => {
		expect(temperatureColor(-40)).toBe(temperatureColor(-15));
		expect(temperatureColor(45)).toBe(temperatureColor(33));
	});
});
