import type { Handle } from '@sveltejs/kit/hooks';
import { SITE_ORIGIN } from '$app/env/public';
import { FORECAST_ORIGIN } from '#lib/weather/index.ts';

if (!SITE_ORIGIN) {
	console.warn('SITE_ORIGIN is missing: shared links show no image. See docs/deployment.md.');
}

/** Runs only while the page is prerendered, there is no server. */
export const handle: Handle = ({ event, resolve }) =>
	resolve(event, {
		transformPageChunk: ({ html }) => html.replace('%weather.origin%', FORECAST_ORIGIN)
	});
