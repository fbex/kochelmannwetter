/**
 * Position of the sun, accurate to about half a degree. Computed here because
 * the sky needs it for any moment, and because the sunrise and sunset times
 * of the forecast have no meaning during polar day and polar night.
 */
const RAD = Math.PI / 180;
const HOUR = 3_600_000;
/** Elevation at sunrise and sunset, including refraction and the sun's radius. */
const HORIZON = -0.833;

function solarTerms(time: number) {
	const days = time / 86_400_000 - 10957.5; // since J2000
	const anomaly = (357.529 + 0.98560028 * days) * RAD;
	const meanLongitude = 280.459 + 0.98564736 * days;
	const longitude =
		(meanLongitude + 1.915 * Math.sin(anomaly) + 0.02 * Math.sin(2 * anomaly)) * RAD;
	const obliquity = 23.439 * RAD;
	const rightAscension =
		Math.atan2(Math.cos(obliquity) * Math.sin(longitude), Math.cos(longitude)) / RAD;
	return {
		declination: Math.asin(Math.sin(obliquity) * Math.sin(longitude)),
		/** Difference between apparent and mean solar time, in degrees. */
		equationOfTime: wrap(meanLongitude - rightAscension)
	};
}

/** Wraps an angle to -180…180 degrees. */
const wrap = (degrees: number): number => ((((degrees + 180) % 360) + 360) % 360) - 180;

export interface SunPosition {
	/** Degrees above the horizon. */
	elevation: number;
	/** Hours before (negative) or after solar noon, from -12 to 12. */
	hoursFromNoon: number;
}

export function sunPosition(time: number, latitude: number, longitude: number): SunPosition {
	const { declination, equationOfTime } = solarTerms(time);
	const utcHours = (time / HOUR) % 24;
	const hourAngle = wrap(utcHours * 15 - 180 + longitude + equationOfTime);
	const sine =
		Math.sin(latitude * RAD) * Math.sin(declination) +
		Math.cos(latitude * RAD) * Math.cos(declination) * Math.cos(hourAngle * RAD);
	return { elevation: Math.asin(sine) / RAD, hoursFromNoon: hourAngle / 15 };
}

export type DaylightKind = 'normal' | 'polar-day' | 'polar-night';

export function daylightKind(time: number, latitude: number): DaylightKind {
	const declination = solarTerms(time).declination / RAD;
	if (90 - Math.abs(latitude - declination) < HORIZON) return 'polar-night';
	if (Math.abs(latitude + declination) - 90 > HORIZON) return 'polar-day';
	return 'normal';
}

/** Days between two new moons. */
const LUNAR_MONTH = 29.530588853;
const KNOWN_NEW_MOON = Date.UTC(2000, 0, 6, 18, 14);

/** Phase of the moon: 0 is new moon, 0.5 is full moon. Accurate to about half a day. */
export function moonPhase(time: number): number {
	const months = (time - KNOWN_NEW_MOON) / 86_400_000 / LUNAR_MONTH;
	return months - Math.floor(months);
}
