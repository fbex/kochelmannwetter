import { describe, expect, it } from 'vitest';
import { daylightKind, moonPhase, sunPosition } from './sun.ts';

describe('sunPosition', () => {
	it.each([
		// Sunrise and sunset in Munich as reported by Open-Meteo.
		['sunrise', '2026-12-27T07:03:00Z'],
		['sunset', '2026-12-27T15:26:00Z']
	])('is at the horizon at %s', (_, time) => {
		expect(sunPosition(Date.parse(time), 48.14, 11.58).elevation).toBeCloseTo(-0.83, 0);
	});

	it('stands above the equator at noon on the equinox', () => {
		const { elevation, hoursFromNoon } = sunPosition(Date.parse('2026-03-20T12:07:00Z'), 0, 0);
		expect(elevation).toBeGreaterThan(89);
		expect(hoursFromNoon).toBeCloseTo(0, 1);
	});
});

describe('daylightKind', () => {
	const winter = Date.parse('2026-12-27T12:00:00Z');
	const summer = Date.parse('2026-06-21T12:00:00Z');

	it.each([
		['Tromsø in winter', winter, 69.65, 'polar-night'],
		['Tromsø in summer', summer, 69.65, 'polar-day'],
		['Antarctica in December', winter, -75, 'polar-day'],
		['Munich in winter', winter, 48.14, 'normal']
	])('%s', (_, time, latitude, expected) => {
		expect(daylightKind(time, latitude)).toBe(expected);
	});
});

describe('moonPhase', () => {
	it.each([
		['full moon', '2025-01-13T22:27:00Z', 0.5],
		['first quarter', '2025-01-06T23:56:00Z', 0.25],
		['full moon', '2026-01-03T10:03:00Z', 0.5]
	])('knows the %s of %s', (_, time, phase) => {
		expect(Math.abs(moonPhase(Date.parse(time)) - phase)).toBeLessThan(0.03);
	});
});
