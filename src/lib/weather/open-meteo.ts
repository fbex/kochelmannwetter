/** Adapter for Open-Meteo, see docs/apis/open-meteo.md. */
import { conditionFromWmoCode } from './conditions.ts';
import { request, roundCoordinate, type Fetch } from './http.ts';
import { WeatherError, type Forecast, type Place } from './types.ts';

/** The page connects to this origin early, see src/hooks.server.ts. */
export const FORECAST_ORIGIN = 'https://api.open-meteo.com';
const FORECAST_URL = `${FORECAST_ORIGIN}/v1/forecast`;
const SEARCH_URL = 'https://geocoding-api.open-meteo.com/v1/search';
const PLACE_URL = 'https://geocoding-api.open-meteo.com/v1/get';

const CURRENT = [
	'temperature_2m',
	'apparent_temperature',
	'relative_humidity_2m',
	'weather_code',
	'cloud_cover',
	'wind_speed_10m',
	'wind_gusts_10m',
	'wind_direction_10m'
];
const HOURLY = [
	'temperature_2m',
	'apparent_temperature',
	'precipitation',
	'cloud_cover',
	'weather_code',
	'wind_speed_10m',
	'wind_gusts_10m'
];
const DAILY = [
	'weather_code',
	'temperature_2m_max',
	'temperature_2m_min',
	'precipitation_probability_max',
	'sunrise',
	'sunset',
	'uv_index_max'
];

/** 24 hours to travel through, plus two days in which a saved forecast works offline. */
const FORECAST_HOURS = 72;

interface ForecastResponse {
	timezone: string;
	utc_offset_seconds: number;
	current: {
		time: string;
		temperature_2m: number;
		apparent_temperature: number;
		relative_humidity_2m: number;
		weather_code: number;
		cloud_cover: number;
		wind_speed_10m: number;
		wind_gusts_10m: number;
		wind_direction_10m: number;
	};
	minutely_15: { time: string[]; precipitation: (number | null)[] };
	hourly: {
		time: string[];
		temperature_2m: number[];
		apparent_temperature: number[];
		precipitation: (number | null)[];
		cloud_cover: number[];
		weather_code: number[];
		wind_speed_10m: number[];
		/** Missing in older responses, such as the recorded one. */
		wind_gusts_10m?: (number | null)[];
	};
	daily: {
		time: string[];
		weather_code: number[];
		temperature_2m_max: number[];
		temperature_2m_min: number[];
		precipitation_probability_max: (number | null)[];
		sunrise: string[];
		sunset: string[];
		uv_index_max: (number | null)[];
	};
}

interface PlaceResponse {
	id: number;
	name: string;
	latitude: number;
	longitude: number;
	country?: string;
	country_code?: string;
	admin1?: string;
}

async function requestJson<T>(url: URL, fetch: Fetch, signal?: AbortSignal): Promise<T> {
	return readJson<T>(await request(url, fetch, signal));
}

async function readJson<T>(response: Response): Promise<T> {
	if (response.status === 429) {
		throw new WeatherError('rate-limited', 'Open-Meteo request limit exceeded');
	}
	if (!response.ok) {
		throw new WeatherError('service', `Open-Meteo answered with status ${response.status}`);
	}
	return (await response.json()) as T;
}

export async function fetchForecast(
	place: Pick<Place, 'latitude' | 'longitude'>,
	{ fetch = globalThis.fetch, signal }: { fetch?: Fetch; signal?: AbortSignal } = {}
): Promise<Forecast> {
	const url = new URL(FORECAST_URL);
	url.search = new URLSearchParams({
		latitude: String(roundCoordinate(place.latitude)),
		longitude: String(roundCoordinate(place.longitude)),
		timezone: 'auto',
		forecast_days: '10',
		current: CURRENT.join(),
		hourly: HOURLY.join(),
		forecast_hours: String(FORECAST_HOURS),
		daily: DAILY.join(),
		minutely_15: 'precipitation',
		forecast_minutely_15: '12'
	}).toString();
	return toForecast(await requestJson<ForecastResponse>(url, fetch, signal));
}

export function toForecast(response: ForecastResponse): Forecast {
	const { current, minutely_15: quarters, hourly, daily } = response;
	// Open-Meteo sends times without a time zone, all with the same offset. This also holds after
	// the clocks change, so they are not always the local time of the place.
	const toInstant = (local: string) =>
		Date.parse(`${local}:00Z`) - response.utc_offset_seconds * 1000;

	return {
		timeZone: supportedTimeZone(response.timezone, response.utc_offset_seconds),
		current: {
			time: toInstant(current.time),
			temperature: current.temperature_2m,
			feelsLike: current.apparent_temperature,
			humidity: current.relative_humidity_2m / 100,
			condition: conditionFromWmoCode(current.weather_code),
			clouds: current.cloud_cover / 100,
			windSpeed: current.wind_speed_10m,
			windGusts: current.wind_gusts_10m,
			windDirection: current.wind_direction_10m
		},
		hourly: hourly.time.map((time, i) => ({
			time: toInstant(time),
			temperature: hourly.temperature_2m[i],
			feelsLike: hourly.apparent_temperature[i],
			condition: conditionFromWmoCode(hourly.weather_code[i]),
			clouds: hourly.cloud_cover[i] / 100,
			precipitation: hourly.precipitation[i] ?? 0,
			windSpeed: hourly.wind_speed_10m[i],
			windGusts: hourly.wind_gusts_10m?.[i] ?? null
		})),
		nextHours: quarters.time.map((time, i) => ({
			time: toInstant(time),
			// Sum of 15 minutes to rate per hour.
			precipitation: (quarters.precipitation[i] ?? 0) * 4
		})),
		daily: daily.time.map((date, i) => {
			const chance = daily.precipitation_probability_max[i];
			return {
				date,
				condition: conditionFromWmoCode(daily.weather_code[i]),
				temperatureMin: daily.temperature_2m_min[i],
				temperatureMax: daily.temperature_2m_max[i],
				precipitationChance: chance === null ? null : chance / 100,
				sunrise: toInstant(daily.sunrise[i]),
				sunset: toInstant(daily.sunset[i]),
				uvIndex: daily.uv_index_max[i]
			};
		})
	};
}

/**
 * Time zones are added now and then, and older browsers do not know the new names. They get the
 * current offset instead, which is right until the clocks change. The sign is reversed in "Etc" names.
 */
function supportedTimeZone(name: string, utcOffsetSeconds: number): string {
	try {
		new Intl.DateTimeFormat('de-DE', { timeZone: name });
		return name;
	} catch {
		const hours = Math.round(utcOffsetSeconds / 3600);
		return `Etc/GMT${hours > 0 ? '-' : '+'}${Math.abs(hours)}`;
	}
}

/** "am See" in "Kochel am See", "bei München" in "Haar bei München". */
const NAME_ADDITION = /\s+(am|an|auf|bei|im|in|ob|vor)\s.*$/i;

/**
 * Finds places by name or postal code. The place data knows some places only
 * by their short name, so a search without results is repeated without the addition.
 */
export async function searchPlaces(
	query: string,
	{ fetch = globalThis.fetch, signal }: { fetch?: Fetch; signal?: AbortSignal } = {}
): Promise<Place[]> {
	const places = await requestPlaces(query, fetch, signal);
	const shortName = query.replace(NAME_ADDITION, '');
	if (places.length > 0 || shortName === query) return places;
	return requestPlaces(shortName, fetch, signal);
}

async function requestPlaces(query: string, fetch: Fetch, signal?: AbortSignal): Promise<Place[]> {
	const url = new URL(SEARCH_URL);
	url.search = new URLSearchParams({ name: query, count: '6', language: 'de' }).toString();
	const { results = [] } = await requestJson<{ results?: PlaceResponse[] }>(url, fetch, signal);
	return results.map(toPlace);
}

/** Finds the place with this id, which comes from an earlier search. Null if there is none. */
export async function fetchPlace(
	id: string,
	{ fetch = globalThis.fetch, signal }: { fetch?: Fetch; signal?: AbortSignal } = {}
): Promise<Place | null> {
	const url = new URL(PLACE_URL);
	url.search = new URLSearchParams({ id, language: 'de' }).toString();
	const response = await request(url, fetch, signal);
	// Open-Meteo answers unknown and impossible ids with 400 instead of 404.
	if (response.status === 400) return null;
	return toPlace(await readJson<PlaceResponse>(response));
}

const toPlace = (response: PlaceResponse): Place => ({
	id: String(response.id),
	name: response.name,
	region: response.admin1,
	country: response.country,
	countryCode: response.country_code,
	latitude: response.latitude,
	longitude: response.longitude
});
