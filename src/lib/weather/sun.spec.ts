import { describe, expect, it } from 'vitest';
import { daylightKind, sunPosition } from './sun.ts';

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
