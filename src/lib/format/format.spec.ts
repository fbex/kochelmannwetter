import { describe, expect, it } from 'vitest';
import {
	describeAge,
	describeAirQuality,
	describeAlertPeriod,
	describeAlerts,
	describeOutlook,
	describePollen,
	describeProblems,
	describeRadarOutlook,
	describeRate,
	formatAlertEvent
} from './describe.ts';
import {
	formatDay,
	formatDegrees,
	formatTime,
	formatUvIndex,
	formatWindDirection,
	localDate,
	nearestHour
} from './format.ts';

const BERLIN = 'Europe/Berlin';
const now = Date.parse('2026-12-27T15:45:00Z');

describe('numbers and times', () => {
	it('uses a real minus sign and avoids minus zero', () => {
		expect(formatDegrees(-3.1)).toBe('−3°');
		expect(formatDegrees(-0.4)).toBe('0°');
	});

	it('shows times in the local time of the place', () => {
		expect(formatTime(now, BERLIN)).toBe('16:45');
		expect(formatTime(now, 'Asia/Shanghai')).toBe('23:45');
	});

	it('follows the clock when it changes within a forecast', () => {
		// Summer time starts on 28 March 2027 at 01:00 UTC and ends on 31 October 2027 at 01:00 UTC.
		expect(formatTime(Date.parse('2027-03-28T00:59:00Z'), BERLIN)).toBe('01:59');
		expect(formatTime(Date.parse('2027-03-28T01:00:00Z'), BERLIN)).toBe('03:00');
		expect(formatTime(Date.parse('2027-10-31T00:59:00Z'), BERLIN)).toBe('02:59');
		expect(formatTime(Date.parse('2027-10-31T01:00:00Z'), BERLIN)).toBe('02:00');
		expect(nearestHour(Date.parse('2027-03-28T00:40:00Z'), BERLIN)).toBe(3);
		// With the winter offset, this would still be the day before.
		expect(localDate(Date.parse('2027-03-28T22:30:00Z'), BERLIN)).toBe('2027-03-29');
	});

	it('knows that other places change on other days or never', () => {
		const march = Date.parse('2027-03-20T12:00:00Z');
		expect(formatTime(march, BERLIN)).toBe('13:00');
		expect(formatTime(march, 'America/New_York')).toBe('08:00');
		expect(formatTime(march, 'Asia/Kolkata')).toBe('17:30');
		expect(formatTime(march, 'Australia/Sydney')).toBe('23:00');
	});

	it('writes midnight as 00:00', () => {
		expect(formatTime(Date.parse('2026-12-27T23:00:00Z'), BERLIN)).toBe('00:00');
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

	it('sums up all alerts', () => {
		const alert = {
			id: '1',
			severity: 'moderate' as const,
			event: 'STURMBÖEN',
			headline: '',
			description: '',
			instruction: null,
			onset: Date.parse('2026-12-28T02:00:00Z'),
			expires: null
		};
		expect(describeAlerts([], now, BERLIN)).toBeNull();
		expect(describeAlerts([alert], now, BERLIN)).toBe('Sturmböen ab morgen, 03:00 Uhr');
		expect(describeAlerts([alert, alert], now, BERLIN)).toBe('Sturmböen ab morgen, 03:00 Uhr (+1)');
	});

	it('mentions what is missing or old', () => {
		const texts = (problems: Parameters<typeof describeProblems>[0]) =>
			describeProblems(problems).map(({ text }) => text);
		const alerts = { status: 'ok' as const, alerts: [] };
		expect(texts({ saved: false, alerts, error: null })).toEqual([]);
		expect(texts({ saved: false, alerts: null, error: null })).toEqual([]);
		expect(texts({ saved: true, alerts: null, error: null })).toEqual([
			'Amtliche Warnungen werden abgerufen …'
		]);
		expect(texts({ saved: true, alerts: { status: 'unavailable' }, error: 'network' })).toEqual([
			'Amtliche Warnungen sind gerade nicht abrufbar.',
			'Keine Verbindung. Du siehst die letzte Vorhersage.'
		]);
		expect(describeProblems({ saved: false, alerts, error: 'service' })).toEqual([
			{
				text: 'Die Aktualisierung hat nicht geklappt. Du siehst die letzte Vorhersage.',
				urgent: true
			}
		]);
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
