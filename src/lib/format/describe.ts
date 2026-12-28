/** German descriptions of the weather. */
import type {
	Condition,
	Place,
	Pollen,
	PollenKind,
	WeatherAlert,
	WeatherErrorReason
} from '../weather/types.ts';
import { WET_RATE, type RadarOutlook } from '../weather/radar.ts';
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

/** The radar cannot tell rain from snow, so its texts speak of precipitation. */
export function describeRadarOutlook(
	{ wet, until, complete }: RadarOutlook,
	utcOffsetSeconds: number
): string {
	const clock = `${formatTime(until, utcOffsetSeconds)} Uhr`;
	if (complete)
		return wet ? `Niederschlag bis mindestens ${clock}` : `Trocken bis mindestens ${clock}`;
	return wet ? `Niederschlag bis etwa ${clock}` : `Trocken bis etwa ${clock}`;
}

/** Classes of the German weather service for the amount in one hour. */
export function describeRate(rate: number): string {
	if (rate < WET_RATE) return 'kein Niederschlag';
	if (rate < 2.5) return 'leichter Niederschlag';
	if (rate < 10) return 'mäßiger Niederschlag';
	if (rate < 50) return 'starker Niederschlag';
	return 'sehr starker Niederschlag';
}

/** Levels of the European Air Quality Index. */
export function describeAirQuality(index: number): string {
	if (index <= 20) return 'Gut';
	if (index <= 40) return 'Akzeptabel';
	if (index <= 60) return 'Mäßig';
	if (index <= 80) return 'Schlecht';
	if (index <= 100) return 'Sehr schlecht';
	return 'Extrem schlecht';
}

const POLLEN_KINDS: Record<PollenKind, string> = {
	alder: 'Erle',
	birch: 'Birke',
	grass: 'Gräser',
	mugwort: 'Beifuß',
	olive: 'Olive',
	ragweed: 'Ambrosia'
};

/** For example "Birke, hoch". */
export const describePollen = ({ kind, level }: Pollen): string =>
	`${POLLEN_KINDS[kind]}, ${level === 'high' ? 'hoch' : 'mäßig'}`;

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
