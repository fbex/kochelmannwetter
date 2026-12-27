import {
	fetchAlerts,
	fetchForecast,
	WeatherError,
	type AlertResult,
	type Forecast,
	type Place,
	type WeatherErrorReason
} from '../weather/index.ts';

/** Open-Meteo updates its current values every 15 minutes. */
const MAX_AGE = 15 * 60_000;

/** Loads the weather for one place at a time. A new request cancels the previous one. */
export class Weather {
	forecast = $state.raw<Forecast | null>(null);
	/** Null while loading. */
	alerts = $state.raw<AlertResult | null>(null);
	error = $state<WeatherErrorReason | null>(null);
	loading = $state(false);

	#controller: AbortController | null = null;
	#placeKey: string | null = null;
	#loadedAt = 0;

	async load(place: Place): Promise<void> {
		this.#controller?.abort();
		const controller = new AbortController();
		this.#controller = controller;
		const { signal } = controller;

		// Keep showing the old values during a refresh, but never those of another place.
		const placeKey = `${place.id}:${place.latitude}:${place.longitude}`;
		if (this.#placeKey !== placeKey) {
			this.forecast = null;
			this.alerts = null;
			this.#placeKey = placeKey;
		}
		this.error = null;
		this.loading = true;

		void fetchAlerts(place, { signal }).then(
			(alerts) => {
				if (!signal.aborted) this.alerts = alerts;
			},
			() => {} // only rejects when aborted
		);

		try {
			const forecast = await fetchForecast(place, { signal });
			if (signal.aborted) return;
			this.forecast = forecast;
			this.#loadedAt = Date.now();
		} catch (error) {
			if (signal.aborted) return;
			this.error = error instanceof WeatherError ? error.reason : 'service';
		} finally {
			if (this.#controller === controller) this.loading = false;
		}
	}

	/** Loads again if the values are out of date, for example when returning to the tab. */
	refresh(place: Place): void {
		if (!this.loading && Date.now() - this.#loadedAt > MAX_AGE) void this.load(place);
	}

	cancel(): void {
		this.#controller?.abort();
	}
}
