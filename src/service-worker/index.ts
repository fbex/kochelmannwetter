/**
 * Keeps a copy of the app for times without a network. It knows nothing about the weather:
 * requests to other hosts pass through, saved forecasts live in src/lib/state/forecasts.ts.
 */
import { version } from '$app/env';
import { immutable, prerendered } from '$app/manifest';
import { self } from '$app/service-worker';

const CACHE_PREFIX = 'app-';
const CACHE = CACHE_PREFIX + version;
/** After this time a weak connection counts as none. */
const PAGE_TIMEOUT = 4000;

/** The paths are relative to the folder of this file, and the start page has an empty path. */
const base = new URL('./', self.location.href);
const toPathname = ({ path }: { path: string }) => new URL(path, base).pathname;
const files = new Set(immutable.map(toPathname));
const pages = new Set(prerendered.map(toPathname));

self.addEventListener('install', (event) => {
	const install = async () => {
		const cache = await caches.open(CACHE);
		// Pages keep their address between versions, so the HTTP cache could hold an old one.
		const requests = [...pages].map((path) => new Request(path, { cache: 'no-cache' }));
		await cache.addAll([...files, ...requests]);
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
	else if (request.mode === 'navigate' && pages.has(pathname))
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
