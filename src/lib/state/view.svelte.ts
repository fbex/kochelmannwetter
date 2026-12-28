import {
	fetchPlace,
	WeatherError,
	type Place,
	type WeatherAlert,
	type WeatherErrorReason
} from '../weather/index.ts';
import { OverviewWeather } from './overview-weather.svelte.ts';
import { Places } from './places.svelte.ts';
import { Weather } from './weather.svelte.ts';

/** What the app shows: a place, its weather and the chosen moment. The same in both looks. */
export class View {
	readonly places = new Places();
	readonly weather = new Weather();
	readonly overviewWeather = new OverviewWeather();

	now = $state(0);
	/** Hours between now and the moment the page shows. */
	hours = $state(0);

	/** An address that does not lead to a place yet. Null as soon as a place is shown. */
	#link = $state<'loading' | 'unknown' | WeatherErrorReason | null>(null);
	#linkController: AbortController | null = null;

	/** Never the user's own place while a link is open: it would look like the linked one. */
	readonly place: Place | null = $derived(this.#link ? null : this.places.selected);
	readonly loading: boolean = $derived(this.weather.loading || this.#link === 'loading');

	/** Alerts that have not expired. Empty does not mean that there are none, see `weather.alerts`. */
	readonly alerts: WeatherAlert[] = $derived(
		(this.weather.alerts?.status === 'ok' ? this.weather.alerts.alerts : []).filter(
			({ expires }) => expires === null || expires > this.now
		)
	);

	/** The radar only covers Germany. The alerts tell whether the device's location lies there. */
	readonly hasRadar: boolean = $derived(
		this.place?.countryCode
			? this.place.countryCode === 'DE'
			: this.weather.alerts !== null && this.weather.alerts.status !== 'not-covered'
	);

	get link() {
		return this.#link;
	}

	/** Shows the place with the id from an address. Null if the address does not contain one. */
	async open(id: string | null): Promise<void> {
		this.#linkController?.abort();
		this.weather.cancel();
		if (!id) {
			this.#link = 'unknown';
			return;
		}
		const controller = new AbortController();
		const { signal } = controller;
		this.#linkController = controller;
		this.#link = 'loading';
		try {
			const linked = this.places.find(id) ?? (await fetchPlace(id, { signal }));
			if (signal.aborted) return;
			if (!linked) {
				this.#link = 'unknown';
				return;
			}
			this.places.visit(linked);
			this.#link = null;
			this.hours = 0;
			this.now = Date.now();
			await this.weather.load(linked);
		} catch (error) {
			if (signal.aborted) return;
			this.#link = error instanceof WeatherError ? error.reason : 'service';
		}
	}

	/** Shows the user's own place, for an address without a place. */
	async openOwn(): Promise<void> {
		this.#linkController?.abort();
		this.weather.cancel();
		this.#link = null;
		this.places.leave();
		if (this.place) await this.weather.load(this.place);
	}

	/** Shows a place that the user has chosen in the app. Keeps the chosen moment. */
	select(next: Place): void {
		this.#linkController?.abort();
		this.#link = null;
		this.now = Date.now();
		// Before the place changes, because that deletes what is known about the own location.
		const loaded = this.overviewWeather.fresh(next);
		this.places.select(next);
		if (loaded) this.weather.show(next, loaded);
		else void this.weather.load(next);
	}

	cancel(): void {
		this.#linkController?.abort();
		this.weather.cancel();
		this.overviewWeather.cancel();
	}
}
