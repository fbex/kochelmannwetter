import { expect, test, type Page } from '@playwright/test';
import places from '../lib/weather/fixtures/places-muenchen.json' with { type: 'json' };
import { chooseMunich, mockServices } from './e2e-helpers.ts';

const MUNICH = '/#muenchen-2867714';
const PLACE_REQUEST = 'https://geocoding-api.open-meteo.com/v1/get*';

const stuttgart = {
	...places.results[0],
	id: 2825297,
	name: 'Stuttgart',
	admin1: 'Baden-Württemberg'
};

const answerPlace = (page: Page) =>
	page.route(PLACE_REQUEST, (route) => {
		const id = new URL(route.request().url()).searchParams.get('id');
		const place = [stuttgart, places.results[0]].find((it) => String(it.id) === id);
		return place
			? route.fulfill({ json: place })
			: route.fulfill({ status: 400, json: { reason: 'Location ID not found.', error: true } });
	});

test.beforeEach(async ({ page }) => {
	await mockServices(page);
	await answerPlace(page);
});

test('opens the place of a link', async ({ page }) => {
	await page.goto('/#stuttgart-2825297');
	await expect(page).toHaveTitle('Stuttgart · Kochelmannwetter');
	await expect(page.getByText('Gefühlt 2°, Wind 7 km/h')).toBeVisible();
});

test('corrects a wrong name in the address', async ({ page }) => {
	await page.goto('/#berlin-2825297');
	await expect(page).toHaveURL('/#stuttgart-2825297');
	await expect(page).toHaveTitle('Stuttgart · Kochelmannwetter');
});

test('writes the chosen place into the address, so that a reload finds it', async ({ page }) => {
	await page.goto('/');
	await chooseMunich(page);
	await expect(page).toHaveURL(MUNICH);
	await page.evaluate(() => localStorage.clear());
	await page.reload();
	await expect(page).toHaveTitle('München · Kochelmannwetter');
});

test('does not replace the own place by a visited one', async ({ page }) => {
	await page.goto('/');
	await chooseMunich(page);
	await expect(page).toHaveURL(MUNICH);

	// A link in an open app only changes the part behind "#".
	await page.goto('/#stuttgart-2825297');
	await expect(page).toHaveTitle('Stuttgart · Kochelmannwetter');
	await expect(page.getByRole('button', { name: 'München', exact: true })).toBeVisible();
	await page.goBack();
	await expect(page).toHaveTitle('München · Kochelmannwetter');

	await page.goForward();
	await expect(page).toHaveTitle('Stuttgart · Kochelmannwetter');
	await page.goto('/datenschutz');
	await page.goto('/');
	await expect(page).toHaveTitle('München · Kochelmannwetter');
});

test('never writes the location of the device into the address', async ({ page, context }) => {
	await context.grantPermissions(['geolocation']);
	await context.setGeolocation({ latitude: 48.13743, longitude: 11.57549 });
	await page.goto(MUNICH);
	await expect(page.getByRole('button', { name: 'München teilen' })).toBeVisible();
	await page.getByRole('button', { name: 'Ort suchen' }).click();
	await page.getByRole('button', { name: 'Meinen Standort verwenden' }).click();

	await expect(page).toHaveTitle('Mein Standort · Kochelmannwetter');
	await expect(page.getByText('Gefühlt 2°, Wind 7 km/h')).toBeVisible();
	await expect(page).toHaveURL('/');
	await expect(page.getByRole('button', { name: /teilen/i })).toHaveCount(0);
});

for (const hash of ['#atlantis-1', '#stuttgart']) {
	test(`says so when ${hash} leads nowhere, even with an own place`, async ({ page }) => {
		await page.goto('/');
		await chooseMunich(page);
		await expect(page).toHaveURL(MUNICH);
		await page.goto(`/${hash}`);
		await expect(
			page.getByRole('heading', { name: 'Dieser Link führt zu keinem Ort' })
		).toBeVisible();
		await expect(page.getByText('Gefühlt')).toBeHidden();

		await page.getByRole('button', { name: 'München', exact: true }).click();
		await expect(page.getByText('Gefühlt 2°, Wind 7 km/h')).toBeVisible();
		await expect(page).toHaveURL(MUNICH);
	});
}

test('offers another try when the place cannot be loaded', async ({ page }) => {
	await page.route(PLACE_REQUEST, (route) => route.fulfill({ status: 429 }));
	await page.goto('/#stuttgart-2825297');
	await expect(page.getByRole('alert')).toContainText('nimmt gerade keine weiteren Anfragen an');
	await answerPlace(page);
	await page.getByRole('button', { name: 'Noch einmal versuchen' }).press('Enter');
	await expect(page.getByRole('heading', { name: 'Wetter in Stuttgart' })).toBeFocused();
});

test('keeps the search open while it tries again on its own', async ({ page }) => {
	await page.route(PLACE_REQUEST, (route) => route.abort());
	await page.goto('/#stuttgart-2825297');
	await expect(page.getByRole('alert')).toContainText('Keine Verbindung');
	await page.getByRole('button', { name: 'Ort suchen' }).click();
	const search = page.getByLabel('Ort oder Postleitzahl');
	await search.fill('Mün');

	await answerPlace(page);
	await page.evaluate(() => window.dispatchEvent(new Event('online')));
	await expect(page).toHaveTitle('Stuttgart · Kochelmannwetter');
	await expect(search).toHaveValue('Mün');
});

test.describe('sharing', () => {
	test('copies the link with the mouse and the keyboard', async ({ page, context }) => {
		await context.grantPermissions(['clipboard-read', 'clipboard-write']);
		await page.addInitScript(() => delete (Navigator.prototype as { share?: unknown }).share);
		await page.goto(MUNICH);
		const copied = () => page.evaluate(() => navigator.clipboard.readText());
		const button = page.getByRole('button', { name: 'München teilen' });

		await button.click();
		await expect(button).toHaveText('Link kopiert');
		expect(new URL(await copied()).hash).toBe('#muenchen-2867714');

		await page.evaluate(() => navigator.clipboard.writeText(''));
		await button.press('Enter');
		await expect.poll(copied).toContain(MUNICH);
	});

	test('opens the menu of the system where there is one', async ({ page }) => {
		await page.addInitScript(() => {
			Object.defineProperty(navigator, 'share', {
				value: (data: ShareData) => {
					document.documentElement.dataset.shared = JSON.stringify(data);
					return Promise.resolve();
				}
			});
		});
		await page.goto(MUNICH);
		await page.getByRole('button', { name: 'München teilen' }).click();
		const shared = await page.locator('html').getAttribute('data-shared');
		expect(JSON.parse(shared ?? '')).toEqual({
			title: 'Wetter in München',
			url: new URL(MUNICH, page.url()).href
		});
	});
});
