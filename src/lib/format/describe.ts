/** German descriptions of the weather. */
import type { Condition, Place, WeatherAlert, WeatherErrorReason } from '../weather/types.ts';
import type { NextChange } from '../weather/timeline.ts';
import { formatDay, formatTime, localDate, nearestHour } from './format.ts';

const CONDITIONS: Record<Condition, string> = {
	clear: 'Sonnig',
	'mostly-clear': 'Meist sonnig',
	'partly-cloudy': 'Teils bewölkt',
	overcast: 'Bedeckt',
	fog: 'Nebel',
	drizzle: 'Nieselregen',
	'light-rain': 'Leichter Regen',
	rain: 'Regen',
	'heavy-rain': 'Kräftiger Regen',
	'freezing-rain': 'Gefrierender Regen',
	'light-snow': 'Leichter Schneefall',
	snow: 'Schneefall',
	'heavy-snow': 'Dichter Schneefall',
	thunderstorm: 'Gewitter'
};

export function describeCondition(condition: Condition, isDay = true): string {
	if (!isDay && condition === 'clear') return 'Klarer Himmel';
	if (!isDay && condition === 'mostly-clear') return 'Meist klar';
	return CONDITIONS[condition];
}

/** For example "Bedeckt, Regen gegen 17 Uhr." */
export function describeOutlook(
	condition: Condition,
	isDay: boolean,
	change: NextChange | null,
	utcOffsetSeconds: number
): string {
	const now = describeCondition(condition, isDay);
	if (!change) return `${now}.`;
	const hour = `gegen ${nearestHour(change.time, utcOffsetSeconds)} Uhr`;
	if (change.kind === 'dry') return `${now}, ${hour} trocken.`;
	return `${now}, ${change.kind === 'snow' ? 'Schnee' : 'Regen'} ${hour}.`;
}

const moment = (time: number, now: number, utcOffsetSeconds: number) => {
	const day = formatDay(localDate(time, utcOffsetSeconds), localDate(now, utcOffsetSeconds));
	const clock = `${formatTime(time, utcOffsetSeconds)} Uhr`;
	if (day === 'Heute') return clock;
	return `${day === 'Morgen' || day === 'Gestern' ? day.toLowerCase() : day}, ${clock}`;
};

/** Age of the values, for example "Stand 10:45 Uhr" or "Stand gestern, 10:45 Uhr". */
export const describeAge = (time: number, now: number, utcOffsetSeconds: number): string =>
	`Stand ${moment(time, now, utcOffsetSeconds)}`;

/** For example "ab morgen, 03:00 Uhr" or "bis 18:00 Uhr". */
export function describeAlertPeriod(
	alert: Pick<WeatherAlert, 'onset' | 'expires'>,
	now: number,
	utcOffsetSeconds: number
): string {
	if (alert.onset > now) return `ab ${moment(alert.onset, now, utcOffsetSeconds)}`;
	if (alert.expires !== null) return `bis ${moment(alert.expires, now, utcOffsetSeconds)}`;
	return 'bis auf Weiteres';
}

/** The weather service writes events in capital letters: "STURMBÖEN" becomes "Sturmböen". */
export const formatAlertEvent = (event: string): string =>
	event.replace(
		/\p{L}+/gu,
		(word) =>
			(LOWER_CASE_WORDS.has(word) ? word[0].toLowerCase() : word[0]) + word.slice(1).toLowerCase()
	);
const LOWER_CASE_WORDS = new Set(['UND', 'MIT', 'VOR', 'DURCH', 'BIS', 'ODER', 'IN', 'ÜBER']);

export const SEVERITY_LABELS: Record<WeatherAlert['severity'], string> = {
	minor: 'Wetterwarnung',
	moderate: 'Markantes Wetter',
	severe: 'Unwetterwarnung',
	extreme: 'Extremes Unwetter'
};

export const ERROR_MESSAGES: Record<WeatherErrorReason, string> = {
	'rate-limited':
		'Der Wetterdienst nimmt gerade keine weiteren Anfragen an. Versuche es später noch einmal.',
	network: 'Keine Verbindung zum Wetterdienst. Prüfe deine Internetverbindung.',
	service: 'Der Wetterdienst antwortet gerade nicht richtig. Versuche es gleich noch einmal.'
};

export const describePlace = (place: Place): string =>
	[place.region, place.country].filter((part) => part && part !== place.name).join(', ');
