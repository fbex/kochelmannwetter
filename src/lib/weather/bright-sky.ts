/** Adapter for Bright Sky, see docs/apis/bright-sky.md. */
import { request, roundCoordinate, type Fetch } from './http.ts';
import type { AlertResult, Place, WeatherAlert } from './types.ts';

const ALERTS_URL = 'https://api.brightsky.dev/alerts';

const SEVERITIES = ['extreme', 'severe', 'moderate', 'minor'] as const;

interface AlertsResponse {
	alerts: {
		id: number;
		status: string;
		onset: string;
		expires: string | null;
		severity: string | null;
		event_de: string | null;
		headline_de: string;
		description_de: string;
		instruction_de: string | null;
	}[];
}

/** Never throws except on abort: the forecast must stay usable without alerts. */
export async function fetchAlerts(
	place: Pick<Place, 'latitude' | 'longitude' | 'countryCode'>,
	{ fetch = globalThis.fetch, signal }: { fetch?: Fetch; signal?: AbortSignal } = {}
): Promise<AlertResult> {
	if (place.countryCode && place.countryCode !== 'DE') return { status: 'not-covered' };

	const url = new URL(ALERTS_URL);
	url.search = new URLSearchParams({
		lat: String(roundCoordinate(place.latitude)),
		lon: String(roundCoordinate(place.longitude))
	}).toString();

	try {
		const response = await request(url, fetch, signal);
		if (response.status === 404) return { status: 'not-covered' };
		if (!response.ok) return { status: 'unavailable' };
		return { status: 'ok', alerts: toAlerts((await response.json()) as AlertsResponse) };
	} catch (error) {
		if (signal?.aborted) throw error;
		return { status: 'unavailable' };
	}
}

/** Most severe alerts first, then by start time. Test alerts are dropped. */
export function toAlerts(response: AlertsResponse): WeatherAlert[] {
	return response.alerts
		.filter((alert) => alert.status !== 'test')
		.map((alert) => ({
			id: String(alert.id),
			severity: SEVERITIES.find((severity) => severity === alert.severity) ?? 'minor',
			event: alert.event_de ?? alert.headline_de,
			headline: alert.headline_de,
			description: alert.description_de,
			instruction: alert.instruction_de,
			onset: Date.parse(alert.onset),
			expires: alert.expires === null ? null : Date.parse(alert.expires)
		}))
		.sort(
			(a, b) => SEVERITIES.indexOf(a.severity) - SEVERITIES.indexOf(b.severity) || a.onset - b.onset
		);
}
