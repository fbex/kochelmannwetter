/**
 * The app's own weather model. The user interface only knows these types and
 * never sees a response from a weather service.
 *
 * All instants are Unix timestamps in milliseconds. Temperatures are in °C,
 * wind speeds in km/h and precipitation rates in mm/h.
 */

export interface Place {
	id: string;
	name: string;
	/** Federal state or similar, tells places with the same name apart. */
	region?: string;
	country?: string;
	countryCode?: string;
	latitude: number;
	longitude: number;
}

export type Condition =
	| 'clear'
	| 'mostly-clear'
	| 'partly-cloudy'
	| 'overcast'
	| 'fog'
	| 'drizzle'
	| 'light-rain'
	| 'rain'
	| 'heavy-rain'
	| 'freezing-rain'
	| 'light-snow'
	| 'snow'
	| 'heavy-snow'
	| 'thunderstorm';

export interface CurrentWeather {
	time: number;
	temperature: number;
	feelsLike: number;
	humidity: number;
	condition: Condition;
	/** Cloud cover from 0 to 1. */
	clouds: number;
	windSpeed: number;
	windGusts: number;
	/** Direction the wind comes from, in degrees. */
	windDirection: number;
}

export interface HourlyWeather {
	time: number;
	temperature: number;
	feelsLike: number;
	condition: Condition;
	clouds: number;
	/** Rate during the hour that ends at `time`. */
	precipitation: number;
	windSpeed: number;
	/**
	 * Strongest gust during the hour that ends at `time`. Null if the model does not provide it,
	 * missing in forecasts that were saved before the app asked for it.
	 */
	windGusts?: number | null;
}

export interface PrecipitationStep {
	/** End of the 15-minute step. */
	time: number;
	precipitation: number;
}

export interface DailyWeather {
	/** Calendar day at the place, as YYYY-MM-DD. */
	date: string;
	condition: Condition;
	temperatureMin: number;
	temperatureMax: number;
	/** Chance of precipitation from 0 to 1, null if the model does not provide it. */
	precipitationChance: number | null;
	sunrise: number;
	sunset: number;
	uvIndex: number | null;
}

export interface Forecast {
	/**
	 * IANA name such as "Europe/Berlin". A fixed difference to UTC would be wrong as soon as the
	 * clocks change within the forecast.
	 */
	timeZone: string;
	current: CurrentWeather;
	hourly: HourlyWeather[];
	/** 15-minute steps for the next three hours. */
	nextHours: PrecipitationStep[];
	daily: DailyWeather[];
}

export interface WeatherAlert {
	id: string;
	severity: 'minor' | 'moderate' | 'severe' | 'extreme';
	event: string;
	headline: string;
	description: string;
	instruction: string | null;
	onset: number;
	expires: number | null;
}

/** "Unavailable" and "no alerts" must stay distinguishable in the user interface. */
export type AlertResult =
	{ status: 'ok'; alerts: WeatherAlert[] } | { status: 'not-covered' } | { status: 'unavailable' };

export type PollenKind = 'alder' | 'birch' | 'grass' | 'mugwort' | 'olive' | 'ragweed';

export interface Pollen {
	kind: PollenKind;
	level: 'moderate' | 'high';
}

export type AirQualityResult =
	| {
			status: 'ok';
			/** European Air Quality Index: 0 is the cleanest, more than 100 extremely poor. */
			index: number;
			/**
			 * Kinds with a relevant amount today, the strongest first. An empty list does not mean clean
			 * air: the service knows six kinds and only covers Europe.
			 */
			pollen: Pollen[];
	  }
	| { status: 'unavailable' };

/** Precipitation around a place at one moment. */
export interface RadarFrame {
	time: number;
	/** True for a forecast, false for a measurement. */
	forecast: boolean;
	/** Rate at the requested place. */
	rate: number;
	/**
	 * Rates in hundredths of mm/h, to keep the many values small. The rows run from north to south
	 * and are evenly spaced in Web Mercator, the projection of common web maps.
	 */
	grid: Uint16Array;
}

export interface Radar {
	/** Edges of the grid in degrees. */
	bounds: { west: number; south: number; east: number; north: number };
	width: number;
	height: number;
	/** In order of time, never empty. */
	frames: RadarFrame[];
}

export type RadarResult =
	{ status: 'ok'; radar: Radar } | { status: 'not-covered' } | { status: 'unavailable' };

export type WeatherErrorReason = 'rate-limited' | 'network' | 'service';

export class WeatherError extends Error {
	readonly reason: WeatherErrorReason;

	constructor(reason: WeatherErrorReason, message: string, options?: ErrorOptions) {
		super(message, options);
		this.name = 'WeatherError';
		this.reason = reason;
	}
}
