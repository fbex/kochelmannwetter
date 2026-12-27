import type { Condition } from './types.ts';

/** WMO weather interpretation codes as used by Open-Meteo. */
const CONDITIONS: Record<number, Condition> = {
	0: 'clear',
	1: 'mostly-clear',
	2: 'partly-cloudy',
	3: 'overcast',
	45: 'fog',
	48: 'fog',
	51: 'drizzle',
	53: 'drizzle',
	55: 'drizzle',
	56: 'freezing-rain',
	57: 'freezing-rain',
	61: 'light-rain',
	63: 'rain',
	65: 'heavy-rain',
	66: 'freezing-rain',
	67: 'freezing-rain',
	71: 'light-snow',
	73: 'snow',
	75: 'heavy-snow',
	77: 'light-snow',
	80: 'light-rain',
	81: 'rain',
	82: 'heavy-rain',
	85: 'light-snow',
	86: 'heavy-snow',
	95: 'thunderstorm',
	96: 'thunderstorm',
	99: 'thunderstorm'
};

export function conditionFromWmoCode(code: number): Condition {
	return CONDITIONS[code] ?? 'overcast';
}

const SNOW: ReadonlySet<Condition> = new Set(['light-snow', 'snow', 'heavy-snow']);
const RAIN: ReadonlySet<Condition> = new Set([
	'drizzle',
	'light-rain',
	'rain',
	'heavy-rain',
	'freezing-rain',
	'thunderstorm'
]);

export const isSnow = (condition: Condition): boolean => SNOW.has(condition);
export const isRain = (condition: Condition): boolean => RAIN.has(condition);
export const isWet = (condition: Condition): boolean => isSnow(condition) || isRain(condition);
