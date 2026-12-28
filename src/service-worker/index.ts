/**
 * Keeps a copy of the app for times without a network. It knows nothing about the weather:
 * requests to other hosts pass through, saved forecasts live in src/lib/state/forecasts.ts.
 */
import { version } from '$app/env';
import { immutable } from '$app/manifest';
import { self } from '$app/service-worker';

const CACHE_PREFIX = 'app-';
const CACHE = CACHE_PREFIX + version;
/** After this time a weak connection counts as none. */
const PAGE_TIMEOUT = 4000;

/**
 * Only the app is stored, in both looks. Other pages always come from the network: the host can put
 * a bot check in front of them, and storing its answer would break the installation.
 */
const PAGES = ['./', './retro'].map((path) => new URL(path, self.location.href).pathname);
/** The paths are relative to the folder of this file. */
const files = new Set(immutable.map(({ path }) => new URL(path, self.location.href).pathname));

self.addEventListener('install', (event) => {
	const install = async () => {
		const cache = await caches.open(CACHE);
		// The pages keep their address between versions, so the HTTP cache could hold old ones.
		await cache.addAll(PAGES.map((path) => new Request(path, { cache: 'no-cache' })));
		// The pages name every file that they need. The map of the radar is missing there: it is
		// larger than the rest of the app and useless without a network.
		const texts = PAGES.map(async (path) => (await cache.match(path))?.text());
		const pages = (await Promise.all(texts)).join('');
		await cache.addAll(
			[...files].filter((path) => pages.includes(path.slice(path.lastIndexOf('/') + 1)))
		);
		// Without it, the old copy would stay until every tab is closed. Open pages of the old
		// version have loaded their files, except for the retro look. If that one is gone from
		// the host, SvelteKit loads the new page instead.
		await self.skipWaiting();
	};
	event.waitUntil(install());
});

self.addEventListener('activate', (event) => {
	const takeOver = async () => {
		const names = await caches.keys();
		const old = names.filter((name) => name.startsWith(CACHE_PREFIX) && name !== CACHE);
		await Promise.all(old.map((name) => caches.delete(name)));
		// The first visit already gets the retro look from the copy when the connection is lost.
		await self.clients.claim();
	};
	event.waitUntil(takeOver());
});

self.addEventListener('fetch', (event) => {
	const { request } = event;
	const { origin, pathname } = new URL(request.url);
	if (request.method !== 'GET' || origin !== self.location.origin) return;

	if (files.has(pathname)) event.respondWith(fromCache(request));
	else if (request.mode === 'navigate' && PAGES.includes(pathname))
		event.respondWith(fetchPage(request));
});

/** The names of these files contain a hash of their content, so a copy is never out of date. */
async function fromCache(request: Request): Promise<Response> {
	// Hosts can send "Vary: Origin". A module then would not match the copy, although it is the same.
	return (await caches.match(request, { ignoreVary: true })) ?? fetch(request);
}

/** Network first, so that a new version arrives with the next visit after a deployment. */
async function fetchPage(request: Request): Promise<Response> {
	const controller = new AbortController();
	const timer = setTimeout(() => controller.abort(), PAGE_TIMEOUT);
	try {
		return await fetch(request, { signal: controller.signal });
	} catch {
		// Without a copy, the browser shows its own error page.
		return (
			(await caches.match(request, { ignoreSearch: true, ignoreVary: true })) ?? Response.error()
		);
	} finally {
		clearTimeout(timer);
	}
}
