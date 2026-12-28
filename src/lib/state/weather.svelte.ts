import {
	fetchAirQuality,
	fetchAlerts,
	fetchForecast,
	WeatherError,
	type AirQualityResult,
	type AlertResult,
	type Forecast,
	type Place,
	type WeatherErrorReason
} from '../weather/index.ts';
import { coversTimeline } from '../weather/timeline.ts';
import { loadForecast, saveForecast } from './forecasts.ts';

/** Open-Meteo updates its current values every 15 minutes. */
export const MAX_AGE = 15 * 60_000;

/** An answer of the weather services from this visit. */
export interface LoadedWeather {
	forecast: Forecast;
	alerts: AlertResult;
	loadedAt: number;
}

/** Tells whether two places need different weather. "Mein Standort" keeps its id when it moves. */
export const weatherKey = ({ id, latitude, longitude }: Place): string =>
	`${id}:${latitude}:${longitude}`;

/** Loads the weather for one place at a time. A new request cancels the previous one. */
export class Weather {
	forecast = $state.raw<Forecast | null>(null);
	/** True while the forecast comes from an earlier visit and is not confirmed yet. */
	saved = $state(false);
	/** Null while loading. */
	alerts = $state.raw<AlertResult | null>(null);
	/** Null while loading. Never saved, so that old values cannot pass as current ones. */
	airQuality = $state.raw<AirQualityResult | null>(null);
	error = $state<WeatherErrorReason | null>(null);
	loading = $state(false);

	#controller: AbortController | null = null;
	#placeKey: string | null = null;
	#loadedAt = 0;

	/** What the overview does not have to load again. Null if something is missing or failed. */
	get loaded(): LoadedWeather | null {
		const { forecast, alerts, saved, error } = this;
		if (!forecast || saved || error || !alerts || alerts.status === 'unavailable') return null;
		return { forecast, alerts, loadedAt: this.#loadedAt };
	}

	/** Shows weather that the overview has already loaded. */
	show(place: Place, { forecast, alerts, loadedAt }: LoadedWeather): void {
		this.#controller?.abort();
		this.#controller = new AbortController();
		this.forecast = forecast;
		this.saved = false;
		this.alerts = alerts;
		this.airQuality = null;
		this.error = null;
		this.loading = false;
		this.#placeKey = weatherKey(place);
		this.#loadedAt = loadedAt;
		this.#loadAirQuality(place, this.#controller.signal);
	}

	async load(place: Place): Promise<void> {
		this.#controller?.abort();
		const controller = new AbortController();
		this.#controller = controller;
		const { signal } = controller;

		// Keep showing the old values during a refresh, but never those of another place.
		const placeKey = weatherKey(place);
		if (this.#placeKey !== placeKey) {
			this.forecast = loadForecast(place, Date.now());
			this.saved = this.forecast !== null;
			this.error = null;
			this.alerts = null;
			this.airQuality = null;
			this.#placeKey = placeKey;
			this.#loadedAt = 0;
		}
		// A note about old values stays until the new ones are here.
		if (!this.forecast) this.error = null;
		this.loading = true;

		void fetchAlerts(place, { signal }).then(
			(alerts) => {
				if (!signal.aborted) this.alerts = alerts;
			},
			() => {} // only rejects when aborted
		);

		this.#loadAirQuality(place, signal);

		try {
			const forecast = await fetchForecast(place, { signal });
			if (signal.aborted) return;
			this.forecast = forecast;
			this.saved = false;
			this.error = null;
			saveForecast(place, forecast);
			this.#loadedAt = Date.now();
		} catch (error) {
			if (signal.aborted) return;
			this.error = error instanceof WeatherError ? error.reason : 'service';
			if (this.forecast && !coversTimeline(this.forecast, Date.now())) this.forecast = null;
		} finally {
			if (this.#controller === controller) this.loading = false;
		}
	}

	#loadAirQuality(place: Place, signal: AbortSignal): void {
		void fetchAirQuality(place, { signal }).then(
			(airQuality) => {
				if (!signal.aborted) this.airQuality = airQuality;
			},
			() => {} // only rejects when aborted
		);
	}

	/** Loads again if the values are out of date, for example when returning to the tab. */
	refresh(place: Place): void {
		if (!this.loading && Date.now() - this.#loadedAt > MAX_AGE) void this.load(place);
	}

	cancel(): void {
		this.#controller?.abort();
	}
}
