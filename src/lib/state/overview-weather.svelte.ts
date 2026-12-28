import { SvelteMap } from 'svelte/reactivity';
import {
	fetchAlerts,
	fetchForecast,
	WeatherError,
	type AlertResult,
	type Forecast,
	type Place,
	type WeatherErrorReason
} from '../weather/index.ts';
import { coversTimeline } from '../weather/timeline.ts';
import { loadForecast, saveForecast } from './forecasts.ts';
import { MAX_AGE, weatherKey, type LoadedWeather } from './weather.svelte.ts';

export interface PlaceWeather {
	forecast: Forecast | null;
	/** True while the forecast comes from an earlier visit and is not confirmed yet. */
	saved: boolean;
	/** Null while loading. */
	alerts: AlertResult | null;
	error: WeatherErrorReason | null;
	/** Zero until everything has arrived, so that the next refresh tries again. */
	loadedAt: number;
}

const NOTHING: PlaceWeather = {
	forecast: null,
	saved: false,
	alerts: null,
	error: null,
	loadedAt: 0
};

/** Loads the weather for all places of the overview. Each place can fail on its own. */
export class OverviewWeather {
	readonly #entries = new SvelteMap<string, PlaceWeather>();
	readonly #controllers = new SvelteMap<string, AbortController>();

	of(place: Place): PlaceWeather {
		return this.#entries.get(weatherKey(place)) ?? NOTHING;
	}

	/** Weather from the last minutes, so that opening a place does not load it again. */
	fresh(place: Place): LoadedWeather | null {
		const { forecast, alerts, loadedAt } = this.of(place);
		if (!forecast || !alerts || Date.now() - loadedAt > MAX_AGE) return null;
		return { forecast, alerts, loadedAt };
	}

	/** Takes over what the view of one place has already loaded. */
	remember(place: Place, weather: LoadedWeather): void {
		this.#set(place, { ...weather, saved: false, error: null });
	}

	/** Loads every place that has no current weather and is not loading yet. */
	refresh(places: Place[]): void {
		for (const place of places) {
			if (!this.fresh(place) && !this.#controllers.has(weatherKey(place))) void this.#load(place);
		}
	}

	cancel(): void {
		for (const controller of this.#controllers.values()) controller.abort();
		this.#controllers.clear();
	}

	#set(place: Place, change: Partial<PlaceWeather>): void {
		this.#entries.set(weatherKey(place), { ...this.of(place), ...change });
	}

	async #load(place: Place): Promise<void> {
		const key = weatherKey(place);
		const controller = new AbortController();
		this.#controllers.set(key, controller);
		const { signal } = controller;

		if (!this.of(place).forecast) {
			const forecast = loadForecast(place, Date.now());
			this.#set(place, { forecast, saved: forecast !== null });
		}

		const loadAlerts = async () => {
			const alerts = await fetchAlerts(place, { signal });
			if (!signal.aborted) this.#set(place, { alerts });
			return alerts.status !== 'unavailable';
		};
		const loadForecastOf = async () => {
			try {
				const forecast = await fetchForecast(place, { signal });
				if (signal.aborted) return false;
				this.#set(place, { forecast, saved: false, error: null });
				saveForecast(place, forecast);
				return true;
			} catch (error) {
				if (signal.aborted) return false;
				const { forecast } = this.of(place);
				this.#set(place, {
					error: error instanceof WeatherError ? error.reason : 'service',
					forecast: forecast && coversTimeline(forecast, Date.now()) ? forecast : null
				});
				return false;
			}
		};

		try {
			const complete = await Promise.all([loadForecastOf(), loadAlerts()]);
			if (!signal.aborted) this.#set(place, { loadedAt: complete.every(Boolean) ? Date.now() : 0 });
		} catch {
			// Only when aborted.
		} finally {
			if (this.#controllers.get(key) === controller) this.#controllers.delete(key);
		}
	}
}
