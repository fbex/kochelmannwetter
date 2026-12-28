import { expect, test, type Page } from '@playwright/test';
import forecast from '../lib/weather/fixtures/forecast-munich.json' with { type: 'json' };
import { mockServices } from './e2e-helpers.ts';

const munich = {
	id: '2867714',
	name: 'München',
	countryCode: 'DE',
	latitude: 48.14,
	longitude: 11.58
};
const hamburg = {
	id: '2911298',
	name: 'Hamburg',
	countryCode: 'DE',
	latitude: 53.55,
	longitude: 9.99
};
const capeTown = {
	id: '3369157',
	name: 'Kapstadt',
	countryCode: 'ZA',
	latitude: -33.93,
	longitude: 18.42
};

async function start(page: Page, places = [munich, hamburg, capeTown]) {
	await page.addInitScript((stored) => {
		localStorage.setItem('kochelmannwetter:favourites', JSON.stringify(stored));
	}, places);
	await page.goto('/');
	await expect(page.getByText('Gefühlt')).toBeVisible();
}

const overview = (page: Page) => page.getByRole('dialog', { name: 'Alle Orte im Überblick' });
const openOverview = (page: Page) => page.getByRole('button', { name: /im Überblick$/ }).click();

test.beforeEach(async ({ page }) => {
	await mockServices(page);
	await page.route('https://api.open-meteo.com/**', (route) => {
		const isCapeTown = route.request().url().includes('latitude=-33.93');
		// The same clock on the wall is one hour earlier in Cape Town.
		return route.fulfill({
			json: isCapeTown
				? { ...forecast, utc_offset_seconds: 7200, timezone: 'Africa/Johannesburg' }
				: forecast
		});
	});
});

test('shows all places and opens one of them', async ({ page }) => {
	await start(page);
	await openOverview(page);
	await expect(overview(page).getByRole('listitem')).toHaveCount(3);
	await expect(overview(page).getByRole('listitem').first()).toContainText('Leichter Regen');
	await expect(overview(page).getByRole('listitem').first()).toContainText('Sturmböen');
	// Alerts only exist for Germany. The time only appears where it differs.
	await expect(overview(page).getByRole('listitem').last()).toContainText('Kapstadt 17:50 Uhr');
	await expect(overview(page).getByRole('listitem').last()).not.toContainText('Sturmböen');

	await overview(page)
		.getByRole('button', { name: /Hamburg/ })
		.click();
	await expect(overview(page)).toBeHidden();
	await expect(page).toHaveTitle('Hamburg · Kochelmannwetter');
	await expect(page.getByRole('button', { name: /^Sturmböen/ })).toBeVisible();
});

test('moves all places through the day and keeps the time', async ({ page }) => {
	await start(page);
	await openOverview(page);
	const slider = overview(page).getByRole('slider', { name: 'Uhrzeit für alle Orte wählen' });
	const track = (await slider.boundingBox())!;
	const knob = (await overview(page).locator('.knob').boundingBox())!;
	const y = knob.y + knob.height / 2;
	await page.mouse.move(knob.x + knob.width / 2, y);
	await page.mouse.down();
	await page.mouse.move(track.x + track.width / 2, y, { steps: 5 });
	await page.mouse.up();
	await expect(overview(page).getByRole('heading')).toHaveText('Morgen, 04:45 Uhr');

	await slider.press('ArrowRight');
	await expect(overview(page).getByRole('heading')).toHaveText('Morgen, 05:00 Uhr');
	await overview(page)
		.getByRole('button', { name: /Hamburg/ })
		.press('Enter');
	await expect(page).toHaveTitle('Hamburg · Kochelmannwetter');
	await expect(page.getByText('Morgen, 05:00 Uhr')).toBeVisible();
});

test('follows the clocks when summer time begins', async ({ page }) => {
	// The recorded forecast, moved to the day before the change in Germany.
	const DAYS = 90;
	const moved = JSON.stringify(forecast).replace(/\d{4}-\d\d-\d\d/g, (date) =>
		new Date(Date.parse(date) + DAYS * 86_400_000).toISOString().slice(0, 10)
	);
	await page.clock.setFixedTime('2027-03-27T15:50:00Z');
	await page.route('https://api.open-meteo.com/**', (route) => {
		const isCapeTown = route.request().url().includes('latitude=-33.93');
		const zone = { utc_offset_seconds: 7200, timezone: 'Africa/Johannesburg' };
		return route.fulfill({
			json: { ...(JSON.parse(moved) as typeof forecast), ...(isCapeTown && zone) }
		});
	});
	await start(page);
	await openOverview(page);
	const last = overview(page).getByRole('listitem').last();
	await expect(last).toContainText('Kapstadt 17:50 Uhr');

	// 24 hours later, the clock shows one hour more. Cape Town now has the same time.
	await overview(page).getByRole('slider').press('End');
	await expect(overview(page).getByRole('heading')).toHaveText('Morgen, 17:45 Uhr');
	await expect(last).not.toContainText('17:45 Uhr');

	await overview(page)
		.getByRole('button', { name: /München/ })
		.press('Enter');
	await expect(page.getByText('Morgen, 17:45 Uhr')).toBeVisible();
});

test('leads back to the same place', async ({ page }) => {
	await start(page);
	const button = page.getByRole('button', { name: /im Überblick$/ });
	await openOverview(page);
	await page.keyboard.press('Escape');
	await expect(overview(page)).toBeHidden();
	await expect(button).toBeFocused();

	await button.press('Enter');
	await overview(page).getByRole('button', { name: 'Überblick schließen' }).click();
	await expect(overview(page)).toBeHidden();
	await expect(page).toHaveTitle('München · Kochelmannwetter');
});

test('works with animated transitions', async ({ page }) => {
	await page.emulateMedia({ reducedMotion: 'no-preference' });
	await start(page);
	await openOverview(page);
	await overview(page)
		.getByRole('button', { name: /Kapstadt/ })
		.click();
	await expect(overview(page)).toBeHidden();
	await expect(page).toHaveTitle('Kapstadt · Kochelmannwetter');
});

test('does not load a place again that the overview has just loaded', async ({ page }) => {
	await start(page);
	const requests: string[] = [];
	page.on('request', (request) => {
		const { host, searchParams } = new URL(request.url());
		if (host === 'api.open-meteo.com') requests.push(searchParams.get('latitude') ?? '');
	});
	await openOverview(page);
	await expect(overview(page).getByText('Leichter Regen')).toHaveCount(3);
	await overview(page)
		.getByRole('button', { name: /Hamburg/ })
		.click();
	await expect(page.getByRole('button', { name: /^Sturmböen/ })).toBeVisible();
	expect(requests.sort()).toEqual(['-33.93', '53.55']);
});

test('says which places failed, without hiding the others', async ({ page }) => {
	await start(page);
	await page.route('https://api.brightsky.dev/**', (route) => route.fulfill({ status: 500 }));
	await page.route('https://api.open-meteo.com/**', (route) =>
		route.request().url().includes('latitude=53.55')
			? route.fulfill({ status: 500 })
			: route.fallback()
	);
	await openOverview(page);
	const [first, second] = await overview(page).getByRole('listitem').all();
	await expect(first).toContainText('Leichter Regen');
	await expect(second).toContainText('Gerade nicht abrufbar');
	await expect(
		overview(page).getByText('Amtliche Warnungen sind gerade nicht abrufbar.')
	).toBeVisible();
});

test('scrolls through many places while the time stays in reach', async ({ page }) => {
	await page.setViewportSize({ width: 390, height: 664 });
	const places = Array.from({ length: 9 }, (_, i) => ({
		...hamburg,
		id: `${i}`,
		name: `Ort ${i}`
	}));
	await start(page, places);
	// Phones show the name of the place instead of the tabs.
	await expect(page.getByRole('button', { name: 'Ort 1', exact: true })).toBeHidden();
	await openOverview(page);

	const last = overview(page).getByRole('button', { name: /Ort 8/ });
	await last.scrollIntoViewIfNeeded();
	const slider = overview(page).getByRole('slider');
	const knob = (await overview(page).locator('.knob').boundingBox())!;
	expect(knob.y + knob.height).toBeLessThan(664);
	await slider.press('End');
	await expect(overview(page).getByRole('heading')).toHaveText('Morgen, 16:45 Uhr');
	await last.click();
	await expect(page).toHaveTitle('Ort 8 · Kochelmannwetter');
});

test('only appears with several places', async ({ page }) => {
	await start(page, [munich]);
	await expect(page.getByRole('button', { name: /im Überblick$/ })).toHaveCount(0);
	await expect(page.getByRole('button', { name: 'München', exact: true })).toBeVisible();
});
