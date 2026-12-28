import type { Handle } from '@sveltejs/kit/hooks';
import { FORECAST_ORIGIN } from '#lib/weather/index.ts';

/** Runs only while the page is prerendered, there is no server. */
export const handle: Handle = ({ event, resolve }) =>
	resolve(event, {
		transformPageChunk: ({ html }) => html.replace('%weather.origin%', FORECAST_ORIGIN)
	});
