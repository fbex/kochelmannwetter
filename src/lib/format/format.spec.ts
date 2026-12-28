import { describe, expect, it } from 'vitest';
import {
	describeAge,
	describeAirQuality,
	describeAlertPeriod,
	describeOutlook,
	describePollen,
	describeRadarOutlook,
	describeRate,
	formatAlertEvent
} from './describe.ts';
import {
	formatDay,
	formatDegrees,
	formatTime,
	formatUvIndex,
	formatWindDirection
} from './format.ts';

const BERLIN = 3600;
const now = Date.parse('2026-12-27T15:45:00Z');

describe('numbers and times', () => {
	it('uses a real minus sign and avoids minus zero', () => {
		expect(formatDegrees(-3.1)).toBe('−3°');
		expect(formatDegrees(-0.4)).toBe('0°');
	});

	it('shows times in the local time of the place', () => {
		expect(formatTime(now, BERLIN)).toBe('16:45');
		expect(formatTime(now, 8 * 3600)).toBe('23:45');
	});

	it('names days relative to today', () => {
		expect(formatDay('2026-12-26', '2026-12-27')).toBe('Gestern');
		expect(formatDay('2026-12-27', '2026-12-27')).toBe('Heute');
		expect(formatDay('2026-12-28', '2026-12-27')).toBe('Morgen');
		expect(formatDay('2026-12-29', '2026-12-27')).toBe('Dienstag');
	});

	it('names wind directions and UV categories', () => {
		expect(formatWindDirection(240)).toBe('Südwest');
		expect(formatWindDirection(350)).toBe('Nord');
		expect(formatUvIndex(0.25)).toBe('0, niedrig');
		expect(formatUvIndex(6.4)).toBe('6, hoch');
	});
});

describe('descriptions', () => {
	it('names the age of old values', () => {
		expect(describeAge(now, now + 3_600_000, BERLIN)).toBe('Stand 16:45 Uhr');
		expect(describeAge(now, now + 86_400_000, BERLIN)).toBe('Stand gestern, 16:45 Uhr');
	});

	it('announces the next change', () => {
		const time = Date.parse('2026-12-27T18:30:00Z');
		expect(describeOutlook('light-rain', false, { kind: 'dry', time }, BERLIN)).toBe(
			'Leichter Regen, gegen 20 Uhr trocken.'
		);
		expect(describeOutlook('clear', false, null, BERLIN)).toBe('Klarer Himmel.');
	});

	it('says when an alert starts or ends', () => {
		const onset = Date.parse('2026-12-28T02:00:00Z');
		const expires = Date.parse('2026-12-28T17:00:00Z');
		expect(describeAlertPeriod({ onset, expires }, now, BERLIN)).toBe('ab morgen, 03:00 Uhr');
		expect(describeAlertPeriod({ onset, expires }, onset, BERLIN)).toBe('bis 18:00 Uhr');
	});

	it('writes events in normal case', () => {
		expect(formatAlertEvent('STURMBÖEN')).toBe('Sturmböen');
		expect(formatAlertEvent('SCHWERES GEWITTER mit ORKANBÖEN')).toBe(
			'Schweres Gewitter mit Orkanböen'
		);
	});

	it('tells how long it stays dry or wet', () => {
		const until = Date.parse('2026-12-27T22:20:00Z');
		expect(describeRadarOutlook({ wet: false, until, complete: false }, BERLIN)).toBe(
			'Trocken bis etwa 23:20 Uhr'
		);
		expect(describeRadarOutlook({ wet: true, until, complete: true }, BERLIN)).toBe(
			'Niederschlag bis mindestens 23:20 Uhr'
		);
	});

	it('names the levels of air quality and pollen', () => {
		expect([20, 21, 60, 80, 100, 101].map(describeAirQuality)).toEqual([
			'Gut',
			'Akzeptabel',
			'Mäßig',
			'Schlecht',
			'Sehr schlecht',
			'Extrem schlecht'
		]);
		expect(describePollen({ kind: 'grass', level: 'high' })).toBe('Gräser, hoch');
		expect(describePollen({ kind: 'mugwort', level: 'moderate' })).toBe('Beifuß, mäßig');
	});

	it('names the strength of precipitation', () => {
		expect([0.12, 0.3, 2.5, 10, 50].map(describeRate)).toEqual([
			'kein Niederschlag',
			'leichter Niederschlag',
			'mäßiger Niederschlag',
			'starker Niederschlag',
			'sehr starker Niederschlag'
		]);
	});
});
