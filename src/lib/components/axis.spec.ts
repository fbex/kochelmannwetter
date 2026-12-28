import { describe, expect, it } from 'vitest';
import { hourMarks } from './axis.ts';

const labels = (start: string, timeZone: string, width = 1280) =>
	hourMarks(Date.parse(start), timeZone, width).map(({ label }) => label);

describe('hourMarks', () => {
	it('marks full local hours, less densely on narrow screens', () => {
		const marks = hourMarks(Date.parse('2026-12-27T15:50:00Z'), 'Europe/Berlin', 390);
		expect(marks.map(({ label }) => label)).toEqual(['20', '00', '04', '08', '12', '16']);
		expect(marks[0].position).toBeCloseTo(3 + 10 / 60);
		expect(labels('2026-12-27T15:50:00Z', 'Asia/Kolkata').slice(0, 2)).toEqual(['22', '00']);
	});

	it('leaves out an hour that summer time skips', () => {
		const start = Date.parse('2027-03-27T21:00:00Z');
		const marks = hourMarks(start, 'Europe/Berlin', 1280);
		expect(marks.slice(0, 4).map(({ label }) => label)).toEqual(['22', '00', '04', '06']);
		expect(marks.slice(0, 4).map(({ position }) => position)).toEqual([0, 2, 5, 7]);
	});

	it('marks an hour once that winter time repeats', () => {
		const start = Date.parse('2027-10-30T20:00:00Z');
		const marks = hourMarks(start, 'Europe/Berlin', 1280);
		expect(marks.slice(0, 4).map(({ label }) => label)).toEqual(['22', '00', '02', '04']);
		expect(marks.slice(0, 4).map(({ position }) => position)).toEqual([0, 2, 4, 7]);
	});

	it('marks the same hour of the next day', () => {
		const all = labels('2026-12-27T15:00:00Z', 'Europe/Berlin');
		expect([all[0], all.at(-1)]).toEqual(['16', '16']);
	});
});
