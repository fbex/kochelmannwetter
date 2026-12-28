import { expect, test, type Page } from '@playwright/test';
import airQuality from '../lib/weather/fixtures/air-quality-munich.json' with { type: 'json' };
import alerts from '../lib/weather/fixtures/alerts-munich.json' with { type: 'json' };
import forecast from '../lib/weather/fixtures/forecast-munich.json' with { type: 'json' };
import radar from '../lib/weather/fixtures/radar-celle.json' with { type: 'json' };

const CELLE = {
	id: '2939969',
	name: 'Celle',
	region: 'Niedersachsen',
	country: 'Deutschland',
	countryCode: 'DE',
	latitude: 52.62264,
	longitude: 10.08047
};

/** Answers all services with recorded responses. The base map has no content. */
async function mockServices(page: Page) {
	// The moment at which the radar response was recorded.
	await page.clock.setFixedTime('2026-12-27T22:13:00Z');
	await page.route('https://api.open-meteo.com/**', (route) => route.fulfill({ json: forecast }));
	await page.route('https://air-quality-api.open-meteo.com/**', (route) =>
		route.fulfill({ json: airQuality })
	);
	await page.route('https://api.brightsky.dev/**', (route) => route.fulfill({ json: alerts }));
	await page.route('https://api.brightsky.dev/radar?**', (route) => route.fulfill({ json: radar }));
	await page.route('https://tiles.openfreemap.org/**', (route) =>
		route.request().url().endsWith('/planet')
			? route.fulfill({
					json: {
						tilejson: '3.0.0',
						tiles: ['https://tiles.openfreemap.org/planet/{z}/{x}/{y}.pbf'],
						maxzoom: 14
					}
				})
			: route.fulfill({ body: '' })
	);
}

async function open(page: Page, place: object = CELLE) {
	await page.addInitScript(
		(value) => localStorage.setItem('kochelmannwetter:selected', JSON.stringify(value)),
		place
	);
	await page.goto('/');
}

const dialogOf = (page: Page) => page.getByRole('dialog', { name: 'Regenradar für Celle' });
const sliderOf = (page: Page) => page.getByRole('slider', { name: 'Zeitpunkt des Radarbilds' });

test.beforeEach(({ page }) => mockServices(page));

test('says how long it stays dry and loads the map only when opened', async ({ page }) => {
	const requests: string[] = [];
	page.on('request', (request) => requests.push(request.url()));
	await open(page);
	const button = page.getByRole('button', { name: 'Regenradar' });
	await expect(button).toBeVisible();
	expect(requests.filter((url) => /openfreemap|\/radar|maplibre/.test(url))).toEqual([]);

	await button.click();
	await expect(dialogOf(page).getByRole('heading')).toHaveText('Trocken bis etwa 00:40 Uhr');
	await expect(dialogOf(page)).toContainText('23:15 Uhr, Vorhersage: kein Niederschlag');
	await expect(page.getByRole('region', { name: 'Karte um Celle' })).toBeVisible();

	await page.keyboard.press('Escape');
	await expect(dialogOf(page)).toBeHidden();
	await expect(button).toBeFocused();
});

test('takes the sky away from behind the status bar while it is open', async ({ page }) => {
	await open(page);
	const beyond = () => page.evaluate(() => getComputedStyle(document.body).backgroundColor);
	await page.getByRole('button', { name: 'Regenradar' }).click();
	await expect(dialogOf(page)).toHaveCSS('background-color', await beyond());

	const radarColor = await beyond();
	await page.keyboard.press('Escape');
	await expect.poll(beyond).not.toBe(radarColor);
});

test('travels through the images with the keyboard', async ({ page }) => {
	await open(page);
	await page.getByRole('button', { name: 'Regenradar' }).click();
	await sliderOf(page).press('End');
	await expect(dialogOf(page)).toContainText('01:05 Uhr, Vorhersage: leichter Niederschlag');
	await sliderOf(page).press('Home');
	await expect(dialogOf(page)).toContainText('22:10 Uhr, gemessen: kein Niederschlag');
});

test('travels through the images by dragging the knob', async ({ page }) => {
	await open(page);
	await page.getByRole('button', { name: 'Regenradar' }).click();
	const knob = await dialogOf(page).locator('.knob').boundingBox();
	const track = await sliderOf(page).boundingBox();
	if (!knob || !track) throw new Error('The slider is not visible');

	const y = knob.y + knob.height / 2;
	await page.mouse.move(knob.x + knob.width / 2, y);
	await page.mouse.down();
	await page.mouse.move(track.x + track.width - 22, y, { steps: 5 });
	await page.mouse.up();
	await expect(dialogOf(page).locator('.label-text')).toHaveText('01:05');
});

test('plays the images and stops at one of them', async ({ page }) => {
	await page.emulateMedia({ reducedMotion: 'no-preference' });
	await open(page);
	await page.getByRole('button', { name: 'Regenradar' }).click();
	const before = await sliderOf(page).inputValue();
	await page.getByRole('button', { name: 'Abspielen' }).click();
	await expect(sliderOf(page)).not.toHaveValue(before);
	await page.getByRole('button', { name: 'Anhalten', exact: true }).click();
	await expect(page.getByRole('button', { name: 'Abspielen' })).toBeVisible();
	expect(Number(await sliderOf(page).inputValue()) % 300_000).toBe(0);
});

test('never looks dry when the radar is unavailable', async ({ page }) => {
	await page.route('https://api.brightsky.dev/radar?**', (route) => route.fulfill({ status: 500 }));
	await open(page);
	await page.getByRole('button', { name: 'Regenradar' }).click();
	await expect(dialogOf(page).getByRole('heading')).toHaveText(
		'Das Radar ist gerade nicht abrufbar'
	);
	await expect(sliderOf(page)).toBeHidden();

	await page.route('https://api.brightsky.dev/radar?**', (route) => route.fulfill({ json: radar }));
	await page.getByRole('button', { name: 'Noch einmal versuchen' }).click();
	await expect(sliderOf(page)).toBeVisible();
});

test('says so without a network and loads as soon as it is back', async ({ page, context }) => {
	await open(page);
	await expect(page.getByRole('button', { name: 'Regenradar' })).toBeVisible();
	await context.setOffline(true);
	await page.route('https://api.brightsky.dev/radar?**', (route) => route.abort());
	await page.getByRole('button', { name: 'Regenradar' }).click();
	await expect(dialogOf(page).getByRole('heading')).toHaveText(
		'Das Radar ist gerade nicht abrufbar'
	);
	await expect(dialogOf(page)).toContainText('Die Karte lässt sich gerade nicht anzeigen.');

	await page.route('https://api.brightsky.dev/radar?**', (route) => route.fulfill({ json: radar }));
	await context.setOffline(false);
	await expect(sliderOf(page)).toBeVisible();
	await expect(page.getByRole('region', { name: 'Karte um Celle' })).toBeVisible();
});

test('says so when the images are old', async ({ page }) => {
	await page.clock.setFixedTime('2026-12-27T22:40:00Z');
	await open(page);
	await page.getByRole('button', { name: 'Regenradar' }).click();
	await expect(dialogOf(page).getByRole('heading')).toHaveText('Letztes Radarbild von 23:05 Uhr');
});

test('keeps the radar when the base map fails', async ({ page }) => {
	await page.route('https://tiles.openfreemap.org/**', (route) => route.abort());
	await open(page);
	await page.getByRole('button', { name: 'Regenradar' }).click();
	await expect(dialogOf(page)).toContainText('Die Landkarte lädt nicht vollständig.');
	await expect(sliderOf(page)).toBeVisible();
});

test('offers no radar outside of Germany', async ({ page }) => {
	await open(page, { ...CELLE, name: 'Wien', countryCode: 'AT' });
	await expect(page.getByRole('paragraph').filter({ hasText: /^Jetzt$/ })).toBeVisible();
	await expect(page.getByRole('button', { name: 'Regenradar' })).toBeHidden();
});

test('plays to the last image with reduced motion', async ({ page }) => {
	await open(page);
	await page.getByRole('button', { name: 'Regenradar' }).click();
	const label = dialogOf(page).locator('.label-text');
	await page.getByRole('button', { name: 'Abspielen' }).click();
	await expect(label).toHaveText('01:05', { timeout: 15_000 });
});
