import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import forecastResponse from '../weather/fixtures/forecast-munich.json';
import { toForecast } from '../weather/open-meteo.ts';
import {
	fetchAirQuality,
	fetchAlerts,
	fetchForecast,
	fetchPlace,
	WeatherError,
	type AlertResult,
	type Place,
	type WeatherAlert
} from '../weather/index.ts';
import { HERE_ID } from './places.svelte.ts';
import { View } from './view.svelte.ts';

vi.mock('../weather/index.ts', { spy: true });

const NOW = Date.parse('2026-12-27T15:50:00Z');
const munich: Place = {
	id: '2867714',
	name: 'München',
	countryCode: 'DE',
	latitude: 48.14,
	longitude: 11.58
};
const stuttgart: Place = { ...munich, id: '2825297', name: 'Stuttgart', latitude: 48.78 };
const zurich: Place = { ...munich, id: '2657896', name: 'Zürich', countryCode: 'CH' };
const here: Place = { id: HERE_ID, name: 'Mein Standort', latitude: 48.14, longitude: 11.58 };

const forecast = toForecast(forecastResponse);
const answerAlerts = (result: AlertResult) => vi.mocked(fetchAlerts).mockResolvedValue(result);

beforeEach(() => {
	vi.useFakeTimers({ now: NOW });
	vi.mocked(fetchForecast).mockResolvedValue(forecast);
	vi.mocked(fetchAirQuality).mockResolvedValue({ status: 'unavailable' });
	vi.mocked(fetchPlace).mockResolvedValue(stuttgart);
	answerAlerts({ status: 'ok', alerts: [] });
});

afterEach(() => {
	vi.useRealTimers();
	vi.clearAllMocks();
});

/** A view that already shows the user's own place. */
function startInMunich() {
	const view = new View();
	view.select(munich);
	return view;
}

describe('open', () => {
	it('shows the place of a link at the current moment', async () => {
		const view = startInMunich();
		view.hours = 5;
		await view.open(stuttgart.id);
		expect(view.place).toEqual(stuttgart);
		expect(view.link).toBeNull();
		expect([view.now, view.hours]).toEqual([NOW, 0]);
		expect(view.weather.forecast).toEqual(forecast);
	});

	it('takes a place from the device without asking the service', async () => {
		const view = startInMunich();
		await view.open(munich.id);
		expect(view.place).toEqual(munich);
		expect(fetchPlace).not.toHaveBeenCalled();
	});

	it('never shows the own place while a link is loading', async () => {
		const view = startInMunich();
		const opened = view.open(stuttgart.id);
		expect(view.place).toBeNull();
		expect(view.loading).toBe(true);
		await opened;
		expect(view.loading).toBe(false);
	});

	it('knows links that lead nowhere', async () => {
		const view = startInMunich();
		await view.open(null);
		expect([view.link, view.place]).toEqual(['unknown', null]);

		vi.mocked(fetchPlace).mockResolvedValue(null);
		await view.open('1');
		expect([view.link, view.place]).toEqual(['unknown', null]);
	});

	it.each([
		['network', new WeatherError('network', '')],
		['service', new Error('unexpected')]
	])('says why a link failed: %s', async (reason, error) => {
		vi.mocked(fetchPlace).mockRejectedValue(error);
		const view = new View();
		await view.open(stuttgart.id);
		expect(view.link).toBe(reason);
		expect(view.loading).toBe(false);
	});

	it('ignores a late answer after another place was chosen', async () => {
		let answer: (place: Place) => void = () => {};
		vi.mocked(fetchPlace).mockReturnValue(new Promise((resolve) => (answer = resolve)));
		const view = new View();
		const opened = view.open(stuttgart.id);
		view.select(munich);
		answer(stuttgart);
		await opened;
		expect(view.place).toEqual(munich);
	});
});

describe('openOwn', () => {
	it('returns from a visited place', async () => {
		const view = startInMunich();
		await view.open(stuttgart.id);
		await view.openOwn();
		expect(view.place).toEqual(munich);
	});

	it('loads nothing without an own place', async () => {
		const view = new View();
		await view.openOwn();
		expect(view.place).toBeNull();
		expect(fetchForecast).not.toHaveBeenCalled();
	});
});

describe('select', () => {
	it('keeps the chosen moment', () => {
		const view = startInMunich();
		view.hours = 5;
		view.select(stuttgart);
		expect(view.hours).toBe(5);
	});

	it('does not load again what the overview has just loaded', () => {
		const view = new View();
		view.overviewWeather.remember(munich, {
			forecast,
			alerts: { status: 'ok', alerts: [] },
			loadedAt: NOW
		});
		view.select(munich);
		expect(view.weather.forecast).toBe(forecast);
		expect(fetchForecast).not.toHaveBeenCalled();
	});
});

describe('alerts', () => {
	it('leaves out expired ones', async () => {
		const alert: WeatherAlert = {
			id: '1',
			event: 'FROST',
			headline: '',
			description: '',
			instruction: null,
			severity: 'minor',
			onset: NOW - 1000,
			expires: NOW + 1000
		};
		const endless = { ...alert, expires: null };
		answerAlerts({ status: 'ok', alerts: [alert, endless] });
		const view = startInMunich();
		await vi.waitFor(() => expect(view.alerts).toEqual([alert, endless]));
		view.now = NOW + 1000;
		expect(view.alerts).toEqual([endless]);
	});
});

describe('hasRadar', () => {
	it('depends on the country', () => {
		const view = startInMunich();
		expect(view.hasRadar).toBe(true);
		view.select(zurich);
		expect(view.hasRadar).toBe(false);
	});

	it.each([
		['ok', { status: 'ok', alerts: [] }, true],
		['unavailable', { status: 'unavailable' }, true],
		['not covered', { status: 'not-covered' }, false]
	] satisfies [string, AlertResult, boolean][])(
		'follows the alerts for the location of the device: %s',
		async (_, result, expected) => {
			answerAlerts(result);
			const view = new View();
			view.select(here);
			expect(view.hasRadar).toBe(false);
			await vi.waitFor(() => expect(view.weather.alerts).toEqual(result));
			expect(view.hasRadar).toBe(expected);
		}
	);
});
