/**
 * German number and time formats. All times are shown in the local time of a time zone, which is an
 * IANA name, or undefined for the time zone of the device.
 */

const pad = (value: number) => String(value).padStart(2, '0');

/** Creating a format is slow, and the time slider needs many of them per second. */
const clocks = new Map<string | undefined, Intl.DateTimeFormat>();

function clockIn(timeZone: string | undefined): Intl.DateTimeFormat {
	let clock = clocks.get(timeZone);
	if (!clock) {
		clock = new Intl.DateTimeFormat('en', {
			timeZone,
			hourCycle: 'h23',
			year: 'numeric',
			month: 'numeric',
			day: 'numeric',
			hour: 'numeric',
			minute: 'numeric'
		});
		clocks.set(timeZone, clock);
	}
	return clock;
}

/** Date whose UTC fields hold the local time, to the minute. */
function local(time: number, timeZone: string | undefined): Date {
	const parts = clockIn(timeZone).formatToParts(time);
	const read = (type: Intl.DateTimeFormatPartTypes) =>
		Number(parts.find((part) => part.type === type)?.value);
	return new Date(
		Date.UTC(read('year'), read('month') - 1, read('day'), read('hour'), read('minute'))
	);
}

/** Rounded, with a real minus sign and without "−0". */
export function formatNumber(value: number): string {
	const rounded = Math.round(value) || 0;
	return rounded < 0 ? `−${-rounded}` : String(rounded);
}

export const formatDegrees = (value: number): string => `${formatNumber(value)}°`;

export const formatPercent = (share: number): string => `${Math.round(share * 100)} %`;

export function formatTime(time: number, timeZone: string | undefined): string {
	const date = local(time, timeZone);
	return `${pad(date.getUTCHours())}:${pad(date.getUTCMinutes())}`;
}

export const localHour = (time: number, timeZone: string | undefined): number =>
	local(time, timeZone).getUTCHours();

/** The full hour nearest to a time, for rough statements such as "gegen 17 Uhr". */
export const nearestHour = (time: number, timeZone: string | undefined): number =>
	localHour(time + 1_800_000, timeZone);

/** Calendar day in the time zone, as YYYY-MM-DD. */
export const localDate = (time: number, timeZone: string | undefined): string =>
	local(time, timeZone).toISOString().slice(0, 10);

const weekday = new Intl.DateTimeFormat('de-DE', { weekday: 'long', timeZone: 'UTC' });

/** "Gestern", "Heute", "Morgen" or the weekday. */
export function formatDay(date: string, today: string): string {
	const days = (Date.parse(date) - Date.parse(today)) / 86_400_000;
	if (days === -1) return 'Gestern';
	if (days === 0) return 'Heute';
	if (days === 1) return 'Morgen';
	return weekday.format(new Date(date));
}

const DIRECTIONS = ['Nord', 'Nordost', 'Ost', 'Südost', 'Süd', 'Südwest', 'West', 'Nordwest'];

export const formatWindDirection = (degrees: number): string =>
	DIRECTIONS[Math.round(degrees / 45) % 8];

/** UV index with the exposure category of the World Health Organization. */
export function formatUvIndex(value: number): string {
	const index = Math.round(value);
	const category =
		index <= 2
			? 'niedrig'
			: index <= 5
				? 'mäßig'
				: index <= 7
					? 'hoch'
					: index <= 10
						? 'sehr hoch'
						: 'extrem';
	return `${index}, ${category}`;
}

export function formatDuration(milliseconds: number): string {
	const minutes = Math.round(milliseconds / 60_000);
	return `${Math.floor(minutes / 60)} Std. ${minutes % 60} Min.`;
}
