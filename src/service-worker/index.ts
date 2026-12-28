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
 * Only the start page is stored. Other pages always come from the network: the host can put
 * a bot check in front of them, and storing its answer would break the installation.
 */
const START_PAGE = new URL('./', self.location.href).pathname;
/** The paths are relative to the folder of this file. */
const files = new Set(immutable.map(({ path }) => new URL(path, self.location.href).pathname));

self.addEventListener('install', (event) => {
	const install = async () => {
		const cache = await caches.open(CACHE);
		// The page keeps its address between versions, so the HTTP cache could hold an old one.
		await cache.add(new Request(START_PAGE, { cache: 'no-cache' }));
		// The page names every file that it needs. The map of the radar is missing there: it is
		// larger than the rest of the app and useless without a network.
		const page = (await (await cache.match(START_PAGE))?.text()) ?? '';
		await cache.addAll(
			[...files].filter((path) => page.includes(path.slice(path.lastIndexOf('/') + 1)))
		);
		// Safe, because the only page has loaded all its files by now. Without it, the old
		// copy would stay until every tab is closed.
		await self.skipWaiting();
	};
	event.waitUntil(install());
});

self.addEventListener('activate', (event) => {
	const removeOldCopies = async () => {
		const names = await caches.keys();
		const old = names.filter((name) => name.startsWith(CACHE_PREFIX) && name !== CACHE);
		await Promise.all(old.map((name) => caches.delete(name)));
	};
	event.waitUntil(removeOldCopies());
});

self.addEventListener('fetch', (event) => {
	const { request } = event;
	const { origin, pathname } = new URL(request.url);
	if (request.method !== 'GET' || origin !== self.location.origin) return;

	if (files.has(pathname)) event.respondWith(fromCache(request));
	else if (request.mode === 'navigate' && pathname === START_PAGE)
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
