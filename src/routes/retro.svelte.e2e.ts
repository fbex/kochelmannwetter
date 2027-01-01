import { expect, test, type Page } from '@playwright/test';
import { chooseMunich, mockServices } from './e2e-helpers.ts';

const MUNICH = '#muenchen-2867714';

const slider = (page: Page) => page.getByRole('slider', { name: 'Uhrzeit wählen' });

test.beforeEach(async ({ page }) => {
	await mockServices(page);
});

test('finds a place and shows its weather', async ({ page }) => {
	await page.goto('/retro');
	await expect(page.getByRole('heading', { name: 'Welches Wetter' })).toBeVisible();
	await chooseMunich(page);
	await expect(page).toHaveURL(`/retro${MUNICH}`);
	await expect(page).toHaveTitle('München · Kochelmannwetter');
	await expect(page.getByText('Jetzt in München')).toBeVisible();
	await expect(page.getByText('Gefühlt 2°, Wind 7 km/h')).toBeVisible();
	// Ten days and the hidden row with the names of the columns.
	await expect(page.getByRole('table').first().getByRole('row')).toHaveCount(11);
	await expect(page.getByRole('row', { name: /Böen 17 km\/h/ })).toBeVisible();
});

test('changes the look and keeps the place and the moment', async ({ page }) => {
	await page.goto('/');
	await chooseMunich(page);
	await slider(page).press('ArrowRight');
	await expect(page.getByText('Heute, 17:00 Uhr')).toBeVisible();

	await page.getByRole('link', { name: 'Wie früher' }).click();
	await expect(page).toHaveURL(`/retro${MUNICH}`);
	await expect(page.getByText('Heute, 17:00 Uhr in München')).toBeVisible();

	await page
		.getByRole('link', { name: /^Zurück/ })
		.first()
		.click();
	await expect(page).toHaveURL(`/${MUNICH}`);
	await expect(page.getByText('Heute, 17:00 Uhr', { exact: true })).toBeVisible();

	await page.goBack();
	await expect(page.getByText('Heute, 17:00 Uhr in München')).toBeVisible();
	await expect(page).toHaveURL(`/retro${MUNICH}`);
});

test('is not remembered by the start page', async ({ page }) => {
	await page.goto('/retro');
	await chooseMunich(page);
	await expect(page.getByText('Jetzt in München')).toBeVisible();
	await page.goto('/');
	await expect(page.getByText('Gefühlt 2°, Wind 7 km/h')).toBeVisible();
	await expect(page.getByRole('link', { name: 'Wie früher' })).toBeVisible();
});

test('shares the place in the retro look', async ({ page, context }) => {
	await context.grantPermissions(['clipboard-read', 'clipboard-write']);
	await page.addInitScript(() => delete (Navigator.prototype as { share?: unknown }).share);
	await page.goto('/retro');
	await chooseMunich(page);
	await page.getByRole('button', { name: 'München teilen' }).click();
	const copied = await page.evaluate(() => navigator.clipboard.readText());
	expect(copied).toBe(new URL(`/retro${MUNICH}`, page.url()).href);
});

test('moves the frog with the mouse and the keyboard', async ({ page }) => {
	await page.goto('/retro');
	await chooseMunich(page);
	const track = (await slider(page).boundingBox())!;
	const y = track.y + track.height / 2;
	// The frog sits half of its width behind the start of the track.
	await page.mouse.move(track.x + 39, y);
	await page.mouse.down();
	await page.mouse.move(track.x + track.width / 2, y, { steps: 5 });
	await page.mouse.up();
	await expect(page.getByText('Morgen, 04:45 Uhr in München')).toBeVisible();
	await slider(page).press('ArrowRight');
	await expect(page.getByText('Morgen, 05:00 Uhr in München')).toBeVisible();
});

test('shows alerts, radar and all places', async ({ page }) => {
	await page.goto('/retro');
	await chooseMunich(page);
	await page.getByRole('button', { name: 'Obacht! Sturmböen ab morgen, 03:00 Uhr' }).click();
	await expect(page.getByRole('dialog', { name: 'Amtliche Warnungen' })).toBeVisible();
	await page.keyboard.press('Escape');

	await page.getByRole('button', { name: 'Regenradar' }).click();
	await expect(page.getByRole('dialog', { name: 'Regenradar für München' })).toBeVisible();
	await page.keyboard.press('Escape');

	await page.getByRole('button', { name: 'Ort suchen' }).click();
	await page.getByLabel('Ort oder Postleitzahl').fill('München');
	await page.getByRole('dialog').getByRole('listitem').nth(1).getByRole('button').click();
	await page.getByRole('button', { name: /als Favorit$/ }).click();
	await expect(page.getByRole('button', { name: /als Favorit$/ })).toHaveAttribute(
		'aria-pressed',
		'true'
	);
	await chooseMunich(page);
	await page.getByRole('button', { name: /im Überblick$/ }).click();
	const overview = page.getByRole('dialog', { name: 'Alle Orte im Überblick' });
	await expect(overview.getByRole('listitem')).toHaveCount(2);
	await overview.getByRole('listitem').first().getByRole('button').click();
	await expect(overview).toBeHidden();
	await expect(page).toHaveURL(/\/retro#/);
});

test('says so when something fails', async ({ page }) => {
	await page.route('https://api.brightsky.dev/**', (route) => route.fulfill({ status: 500 }));
	await page.goto('/retro');
	await chooseMunich(page);
	await expect(page.getByText('Amtliche Warnungen sind gerade nicht abrufbar.')).toBeVisible();

	await page.evaluate(() => localStorage.removeItem('kochelmannwetter:forecasts-1'));
	await page.route('https://api.open-meteo.com/**', (route) => route.fulfill({ status: 500 }));
	await page.reload();
	await expect(page.getByRole('heading', { name: 'Kein Wetter für München' })).toBeVisible();
	await mockServices(page);
	await page.getByRole('button', { name: 'Noch einmal versuchen' }).press('Enter');
	await expect(page.getByRole('heading', { name: 'Wetter in München' })).toBeFocused();
});

test('fits on phones without covering the alert', async ({ page }) => {
	await page.setViewportSize({ width: 390, height: 664 });
	await page.goto('/retro');
	await chooseMunich(page);
	const alert = (await page.getByRole('button', { name: /^Obacht!/ }).boundingBox())!;
	const bubble = (await page.locator('.bubble').boundingBox())!;
	expect(alert.y + alert.height).toBeLessThanOrEqual(bubble.y);
	const horizon = (await page.locator('.horizon').boundingBox())!;
	expect(horizon.y + horizon.height).toBeLessThanOrEqual(664 + 1);
	const width = await page.evaluate(() => document.documentElement.scrollWidth);
	expect(width).toBe(390);
});

test('keeps the buttons clear of a long time and place on phones', async ({ page }) => {
	await page.setViewportSize({ width: 390, height: 664 });
	await page.addInitScript(() =>
		localStorage.setItem(
			'kochelmannwetter:selected',
			JSON.stringify({
				id: '2922530',
				name: 'Garmisch-Partenkirchen',
				region: 'Bayern',
				country: 'Deutschland',
				countryCode: 'DE',
				latitude: 47.49209,
				longitude: 11.09576
			})
		)
	);
	await page.goto('/retro');
	await slider(page).press('End');
	const time = page.getByText('Morgen, 16:45 Uhr in Garmisch-Partenkirchen');
	const { y, height } = (await time.boundingBox())!;
	for (const name of ['Regenradar', 'Garmisch-Partenkirchen teilen']) {
		const button = (await page.getByRole('button', { name }).boundingBox())!;
		expect(button.y).toBeGreaterThanOrEqual(y + height);
	}
});

test('draws the sky at any size', async ({ page }) => {
	await page.goto('/retro');
	await chooseMunich(page);
	// The text usually ends between two pixels, so the height of the sky is rarely even.
	for (const height of [699, 702.4, 706.6]) {
		await page.locator('.hero').evaluate((hero, height) => {
			hero.style.cssText = `box-sizing: border-box; min-height: 0; height: ${height}px`;
		}, height);
		await expect
			.poll(() =>
				page.locator('canvas.screen').evaluate((canvas: HTMLCanvasElement) => {
					const { data } = canvas.getContext('2d')!.getImageData(0, 0, 1, 1);
					return [canvas.height, data[3]];
				})
			)
			.toEqual([Math.ceil(Math.round(height) / 3), 255]);
	}
});

test('has its own preview for shared links', async ({ request }) => {
	const html = await (await request.get('/retro')).text();
	expect(html).toContain('content="Wetter wie früher"');
	expect(html).not.toMatch(/og:url|rel="canonical"/);
	const image = await request.get('/link-preview-retro.jpg');
	expect(html).toContain('https://example.com/link-preview-retro.jpg');
	expect(image.headers()['content-type']).toBe('image/jpeg');
	// WhatsApp ignores larger images.
	expect((await image.body()).length).toBeLessThan(600_000);
});

test('leaves its code and font out of the usual look', async ({ page }) => {
	const requests: string[] = [];
	page.on('request', (request) => requests.push(request.url()));
	await page.goto('/');
	await chooseMunich(page);
	await expect(page.getByText('Gefühlt')).toBeVisible();
	expect(requests.filter((url) => /comic-relief|retro/i.test(url))).toEqual([]);
});
