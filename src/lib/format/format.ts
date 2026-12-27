/** German number and time formats. All times are shown in the local time of the place. */

const pad = (value: number) => String(value).padStart(2, '0');

/** Date whose UTC fields hold the local time of the place. */
const local = (time: number, utcOffsetSeconds: number) => new Date(time + utcOffsetSeconds * 1000);

/** Rounded, with a real minus sign and without "−0". */
export function formatNumber(value: number): string {
	const rounded = Math.round(value) || 0;
	return rounded < 0 ? `−${-rounded}` : String(rounded);
}

export const formatDegrees = (value: number): string => `${formatNumber(value)}°`;

export const formatPercent = (share: number): string => `${Math.round(share * 100)} %`;

export function formatTime(time: number, utcOffsetSeconds: number): string {
	const date = local(time, utcOffsetSeconds);
	return `${pad(date.getUTCHours())}:${pad(date.getUTCMinutes())}`;
}

export const localHour = (time: number, utcOffsetSeconds: number): number =>
	local(time, utcOffsetSeconds).getUTCHours();

/** The full hour nearest to a time, for rough statements such as "gegen 17 Uhr". */
export const nearestHour = (time: number, utcOffsetSeconds: number): number =>
	localHour(time + 1_800_000, utcOffsetSeconds);

/** Calendar day at the place, as YYYY-MM-DD. */
export const localDate = (time: number, utcOffsetSeconds: number): string =>
	local(time, utcOffsetSeconds).toISOString().slice(0, 10);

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
