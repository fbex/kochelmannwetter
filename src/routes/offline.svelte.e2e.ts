import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { extname, join } from 'node:path';
import { expect, test, type BrowserContext, type Page } from '@playwright/test';
import { chooseMunich, mockServices } from './e2e-helpers.ts';

test.use({ serviceWorkers: 'allow' });

/** Resolves as soon as the app is stored on the device and the page uses the copy. */
const appIsStored = (page: Page) =>
	page.evaluate(async () => {
		const { serviceWorker } = navigator;
		await new Promise<void>((resolve) => {
			serviceWorker.addEventListener('controllerchange', () => resolve());
			if (serviceWorker.controller) resolve();
		});
	});

const loseConnection = async (page: Page, context: BrowserContext) => {
	await context.setOffline(true);
	await page.route(/open-meteo\.com|brightsky\.dev/, (route) =>
		route.abort('internetdisconnected')
	);
};

test.describe('without a network', () => {
	test.beforeEach(async ({ page, context }) => {
		await mockServices(page);
		await page.goto('/');
		await chooseMunich(page);
		await expect(page.getByRole('button', { name: /^Sturmböen/ })).toBeVisible();
		await appIsStored(page);
		await loseConnection(page, context);
	});

	test('starts with the last forecast and names its time', async ({ page }) => {
		await page.clock.setFixedTime('2026-12-27T18:30:00Z');
		await page.reload();

		await expect(page.getByText('Jetzt, Stand 16:45 Uhr')).toBeVisible();
		await expect(
			page.getByText('Keine Verbindung. Du siehst die letzte Vorhersage.')
		).toBeVisible();
		await expect(page.getByRole('heading', { name: 'Wind, Stand 16:45 Uhr' })).toBeVisible();
		await expect(page.getByRole('listitem')).toHaveCount(10);
	});

	test('opens the link of a place that is on the device', async ({ page }) => {
		await page.goto('about:blank'); // leaves the app
		await page.goto('/#muenchen-2867714');
		await expect(page.getByText('Jetzt, Stand 16:45 Uhr')).toBeVisible();
	});

	test('also starts in the retro look', async ({ page }) => {
		await page.getByRole('link', { name: 'Wie früher' }).click();
		await expect(page.getByText('Obacht!')).toBeVisible();
		await page.reload();
		await expect(page.getByText('Jetzt, Stand 16:45 Uhr in München')).toBeVisible();
	});

	test('says so when the place of a link is not on the device', async ({ page }) => {
		await page.goto('/#stuttgart-2825297');
		await expect(
			page.getByRole('heading', { name: 'Der Ort lässt sich nicht laden' })
		).toBeVisible();
		await expect(page.getByRole('alert')).toContainText('Keine Verbindung zum Wetterdienst');
	});

	test('never shows old alerts, but says that they are missing', async ({ page }) => {
		await page.reload();
		await expect(page.getByText('Amtliche Warnungen sind gerade nicht abrufbar.')).toBeVisible();
		await expect(page.getByRole('button', { name: /Sturmböen/ })).toBeHidden();
	});

	test('does not show a forecast that is too old', async ({ page }) => {
		await page.clock.setFixedTime('2026-12-29T15:50:00Z');
		await page.reload();
		await expect(page.getByRole('heading', { name: 'Kein Wetter für München' })).toBeVisible();
		await expect(page.getByRole('alert')).toContainText('Keine Verbindung zum Wetterdienst');
	});

	test('updates as soon as the connection is back', async ({ page, context }) => {
		await page.reload();
		await expect(page.getByText('Keine Verbindung.')).toBeVisible();

		await page.unroute(/open-meteo\.com|brightsky\.dev/);
		await context.setOffline(false);
		await expect(page.getByText('Keine Verbindung.')).toBeHidden();
		await expect(page.getByText('Jetzt, Stand')).toBeHidden();
		await expect(page.getByRole('button', { name: /^Sturmböen/ })).toBeVisible();
	});
});

test('says that alerts are still loading while it shows a saved forecast', async ({ page }) => {
	await mockServices(page);
	await page.goto('/');
	await chooseMunich(page);
	await expect(page.getByRole('button', { name: /^Sturmböen/ })).toBeVisible();

	// These services never answer.
	await page.route(/open-meteo\.com|brightsky\.dev/, () => {});
	await page.reload();
	await expect(page.getByText('Jetzt, Stand 16:45 Uhr')).toBeVisible();
	await expect(page.getByText('Amtliche Warnungen werden abgerufen …')).toBeVisible();
});

test('loads a new place that failed as soon as the connection is back', async ({
	page,
	context
}) => {
	await mockServices(page);
	await page.goto('/');
	await chooseMunich(page);
	await expect(page.getByRole('button', { name: /^Sturmböen/ })).toBeVisible();

	// Only the forecast fails, so that the search still offers another place.
	await page.route('https://api.open-meteo.com/**', (route) => route.abort());
	await page.getByRole('button', { name: 'Ort suchen' }).click();
	await page.getByLabel('Ort oder Postleitzahl').fill('München');
	await page.getByRole('dialog').getByRole('listitem').nth(1).getByRole('button').click();
	await expect(page.getByRole('alert')).toContainText('Keine Verbindung zum Wetterdienst');

	await page.unroute('https://api.open-meteo.com/**');
	await mockServices(page);
	await context.setOffline(true);
	await context.setOffline(false);
	await expect(page.getByText('Gefühlt 2°, Wind 7 km/h')).toBeVisible();
});

test('keeps the forecast of the own location only while it is selected', async ({
	page,
	context
}) => {
	const savedPlaces = () =>
		page.evaluate(() => {
			const saved = localStorage.getItem('kochelmannwetter:forecasts-1') ?? '[]';
			return (JSON.parse(saved) as { placeId: string }[]).map(({ placeId }) => placeId);
		});

	await context.grantPermissions(['geolocation']);
	await context.setGeolocation({ latitude: 48.13743, longitude: 11.57549 });
	await mockServices(page);
	await page.goto('/');
	await page.getByRole('button', { name: 'Ort suchen' }).first().click();
	await page.getByRole('button', { name: 'Meinen Standort verwenden' }).click();
	await expect.poll(savedPlaces).toEqual(['here']);

	await chooseMunich(page);
	await expect.poll(savedPlaces).toEqual(['2867714']);
});

test('stores only the app in both looks and files with a hash in their name', async ({ page }) => {
	await page.goto('/');
	await appIsStored(page);
	const paths = await page.evaluate(async () => {
		const [name] = await caches.keys();
		const requests = await (await caches.open(name)).keys();
		return requests.map(({ url }) => new URL(url).pathname);
	});
	expect(paths.filter((path) => !path.startsWith('/_app/immutable/'))).toEqual(['/', '/retro']);
	expect(paths.length).toBeGreaterThan(10);
	// The map of the radar only loads when it is opened.
	expect(paths.filter((path) => path.includes('maplibre'))).toEqual([]);
});

test('can be installed', async ({ page, request }) => {
	await page.goto('/');
	const address = await page.locator('link[rel="manifest"]').getAttribute('href');
	const manifest = (await (await request.get(address ?? '')).json()) as {
		display: string;
		icons: { src: string }[];
	};
	expect(manifest.display).toBe('standalone');
	for (const { src } of manifest.icons) {
		expect((await request.get(src)).headers()['content-type']).toBe('image/png');
	}
});

test.describe('after a deployment', () => {
	const ASSETS = '.cloudflare/output/v1/workers/default/assets';
	const TYPES: Record<string, string> = {
		'.css': 'text/css',
		'.html': 'text/html',
		'.js': 'text/javascript',
		'.json': 'application/json'
	};

	/** Serves the build like the host does. A new release changes the version and the title. */
	async function startHost() {
		const { version } = JSON.parse(await readFile(join(ASSETS, '_app/version.json'), 'utf8')) as {
			version: string;
		};
		let release = 1;
		const server = createServer((request, response) => {
			const { pathname } = new URL(request.url ?? '/', 'http://localhost');
			const pages: Record<string, string> = { '/': '/index.html', '/retro': '/retro.html' };
			const path = pages[pathname] ?? pathname;
			readFile(join(ASSETS, path)).then(
				(content) => {
					const type = TYPES[extname(path)];
					response.setHeader('content-type', type ?? 'application/octet-stream');
					response.end(
						type
							? content
									.toString()
									.replaceAll(version, `release-${release}`)
									.replace('<html', `<html data-release="${release}"`)
							: content
					);
				},
				() => response.writeHead(404).end()
			);
		});
		await new Promise<void>((resolve) => server.listen(0, resolve));
		return {
			url: `http://localhost:${(server.address() as AddressInfo).port}/`,
			deploy: () => (release += 1),
			stop: () => {
				server.closeAllConnections();
				server.close();
			}
		};
	}

	const release = (page: Page) => page.locator('html').getAttribute('data-release');

	test('the next visit shows the new version, also offline', async ({ page }) => {
		const host = await startHost();
		await page.goto(host.url);
		await appIsStored(page);
		host.deploy();

		await page.reload();
		expect(await release(page)).toBe('2');

		await expect.poll(() => page.evaluate(() => caches.keys())).toEqual(['app-release-2']);
		host.stop();
		await page.reload();
		expect(await release(page)).toBe('2');
		await expect(page.getByRole('heading', { name: 'Welches Wetter' })).toBeVisible();
	});

	test('an open app updates itself in the background', async ({ page }) => {
		const host = await startHost();
		await page.goto(host.url);
		await expect(page.getByRole('heading', { name: 'Welches Wetter' })).toBeVisible();
		host.deploy();

		const checked = page.waitForResponse('**/_app/version.json');
		await page.evaluate(() => window.dispatchEvent(new Event('focus')));
		await (await checked).finished();
		expect(await release(page)).toBe('1');

		const reloaded = page.waitForEvent('load');
		await page.evaluate(() => {
			Object.defineProperty(document, 'hidden', { value: true });
			document.dispatchEvent(new Event('visibilitychange'));
		});
		await reloaded;
		expect(await release(page)).toBe('2');
		host.stop();
	});
});
