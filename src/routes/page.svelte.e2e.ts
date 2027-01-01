import { expect, test, type Locator } from '@playwright/test';
import airQuality from '../lib/weather/fixtures/air-quality-munich.json' with { type: 'json' };
import places from '../lib/weather/fixtures/places-muenchen.json' with { type: 'json' };
import { chooseMunich, mockServices } from './e2e-helpers.ts';

test.beforeEach(async ({ page }) => {
	await mockServices(page);
	await page.goto('/');
});

test('finds a place and shows its weather', async ({ page }) => {
	await expect(page.getByRole('heading', { name: 'Welches Wetter' })).toBeVisible();
	await chooseMunich(page);

	await expect(page.getByText('Leichter Regen, gegen 20 Uhr trocken.')).toBeVisible();
	await expect(page.getByText('Gefühlt 2°, Wind 7 km/h')).toBeVisible();
	await expect(page.getByRole('listitem')).toHaveCount(10);
	await expect(page).toHaveTitle('München · Kochelmannwetter');
});

test('continues the sky beyond the upper edge of the page', async ({ page }) => {
	await page.setViewportSize({ width: 390, height: 700 }); // long enough to leave the sky
	await chooseMunich(page);
	await expect(page.locator('canvas.drawn')).toBeVisible();
	await expect(page.locator('html')).toHaveAttribute('style', /--sky-edge: color\(/);
	/** Brightness from 0 to 255. Browsers write the same colour in different ways. */
	const beyond = () =>
		page.evaluate(() => {
			const context = document.createElement('canvas').getContext('2d')!;
			context.fillStyle = getComputedStyle(document.body).backgroundColor;
			context.fillRect(0, 0, 1, 1);
			return context.getImageData(0, 0, 1, 1).data[1];
		});

	const horizon = await page.locator('.horizon').evaluate((it) => it.getBoundingClientRect().top);

	await expect.poll(beyond).toBeLessThan(150);
	await page.mouse.wheel(0, horizon - 50);
	await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(horizon - 60);
	expect(await beyond()).toBeLessThan(150);
	await page.mouse.wheel(0, 250);
	await expect.poll(beyond).toBeGreaterThan(240);
	await page.mouse.wheel(0, -200);
	await expect.poll(beyond).toBeLessThan(150);
});

test('fills the screen of a phone behind its toolbar', async ({ page }) => {
	// Browsers on a desktop have no such toolbar, so the test sets its height.
	await page.setViewportSize({ width: 390, height: 714 });
	await page.evaluate(() => document.documentElement.style.setProperty('--behind-toolbar', '98px'));
	const screenHeight = 714 + 98;
	const top = async (locator: Locator) => (await locator.boundingBox())!.y;

	const sky = (await page.locator('.hero').boundingBox())!;
	expect(sky.y + sky.height).toBeGreaterThanOrEqual(screenHeight);
	expect(await top(page.getByRole('contentinfo'))).toBeGreaterThanOrEqual(screenHeight);

	await chooseMunich(page);
	const days = page.getByRole('heading', { name: 'Zehn Tage' });
	await expect(days).toBeVisible();
	expect(await top(days)).toBeGreaterThanOrEqual(screenHeight);
	// The hours below the curve stay above the toolbar.
	const horizon = (await page.locator('.horizon').boundingBox())!;
	expect(horizon.y + horizon.height).toBeLessThanOrEqual(714 + 1);
});

test('travels through the day with the keyboard', async ({ page }) => {
	await chooseMunich(page);
	const slider = page.getByRole('slider', { name: 'Uhrzeit wählen' });
	await slider.press('End');
	await expect(page.getByText('Morgen, 16:45 Uhr')).toBeVisible();
	await slider.press('Home');
	await expect(page.getByRole('paragraph').filter({ hasText: /^Jetzt$/ })).toBeVisible();
});

test('travels through the day by dragging the knob', async ({ page }) => {
	await chooseMunich(page);
	const slider = page.getByRole('slider', { name: 'Uhrzeit wählen' });
	const knob = await page.locator('.knob').boundingBox();
	const track = await slider.boundingBox();
	if (!knob || !track) throw new Error('The slider is not visible');

	const y = knob.y + knob.height / 2;
	await page.mouse.move(knob.x + knob.width / 2, y);
	await page.mouse.down();
	await page.mouse.move(track.x + track.width / 2, y, { steps: 5 });
	await page.mouse.up();
	await expect(slider).toHaveValue('12');
	await expect(page.getByText('Morgen, 04:45 Uhr')).toBeVisible();
	await expect(page.locator('.label-text')).toHaveText('04:45');
});

test('keeps favourites, the place and the theme after a reload', async ({ page }) => {
	await chooseMunich(page);
	await page.getByRole('button', { name: 'München als Favorit' }).click();
	await page.getByRole('button', { name: 'Dunkles Design' }).click();
	await page.reload();

	await expect(page.getByRole('button', { name: 'München als Favorit' })).toHaveAttribute(
		'aria-pressed',
		'true'
	);
	await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
	await expect(page.getByRole('paragraph').filter({ hasText: /^Jetzt$/ })).toBeVisible();
});

test('shows official alerts with their details', async ({ page }) => {
	await chooseMunich(page);
	await page.getByRole('button', { name: 'Sturmböen ab morgen, 03:00 Uhr' }).click();
	const dialog = page.getByRole('dialog', { name: 'Amtliche Warnungen' });
	await expect(dialog).toContainText('Gilt ab morgen, 03:00 Uhr bis morgen, 18:00 Uhr');
	await page.keyboard.press('Escape');
	await expect(dialog).toBeHidden();
});

test('keeps the alert clear of the temperature curve on phones', async ({ page }) => {
	// From an iPhone SE, where the page scrolls, to one where everything has to fit.
	for (const [width, height, fits] of [
		[375, 553, false],
		[390, 664, true],
		[402, 714, true]
	] as const) {
		await page.setViewportSize({ width, height });
		if (await page.getByRole('heading', { name: 'Welches Wetter' }).isVisible()) {
			await chooseMunich(page);
		}
		const alert = (await page.getByRole('button', { name: /Sturmböen/ }).boundingBox())!;
		const horizon = (await page.locator('.horizon').boundingBox())!;
		// The label of the knob rises up to 12 pixels above the drawing.
		expect(alert.y + alert.height).toBeLessThanOrEqual(horizon.y - 10);
		if (fits) expect(horizon.y + horizon.height).toBeLessThanOrEqual(height + 1);
		// The short name for the little room beside the alert. A phone once showed it in lower case.
		await expect(page.getByRole('button', { name: 'Regenradar' })).toHaveText('Radar', {
			useInnerText: true
		});
	}
});

test('says so when alerts are unavailable', async ({ page }) => {
	await page.route('https://api.brightsky.dev/**', (route) => route.fulfill({ status: 500 }));
	await chooseMunich(page);
	await expect(page.getByText('Amtliche Warnungen sind gerade nicht abrufbar.')).toBeVisible();
	await expect(page.getByText('Leichter Regen, gegen 20 Uhr trocken.')).toBeVisible();
});

test('shows air quality and mentions pollen only when it matters', async ({ page }) => {
	await chooseMunich(page);
	const section = page.locator('section', { hasText: 'Luftqualität' });
	await expect(section).toContainText('Gut');
	await expect(section).not.toContainText('Pollen');

	const hourly = {
		...airQuality.hourly,
		birch_pollen: Array(24).fill(120),
		alder_pollen: Array(24).fill(12)
	};
	await page.route('https://air-quality-api.open-meteo.com/**', (route) =>
		route.fulfill({ json: { ...airQuality, hourly } })
	);
	await page.reload();
	await expect(page.getByRole('heading', { name: 'Pollen heute' })).toBeVisible();
	await expect(section).toContainText('Birke, hoch');
	await expect(section).toContainText('Erle, mäßig');
});

test('says so when the air quality is unavailable', async ({ page }) => {
	await page.route('https://air-quality-api.open-meteo.com/**', (route) =>
		route.fulfill({ status: 500 })
	);
	await chooseMunich(page);
	const section = page.locator('section', { hasText: 'Luftqualität' });
	await expect(section.getByRole('heading', { name: 'Luftqualität, Pollen' })).toBeVisible();
	await expect(section).toContainText('Gerade nicht abrufbar');
	await expect(page.getByText('Leichter Regen, gegen 20 Uhr trocken.')).toBeVisible();
});

test('offers another try when the forecast fails', async ({ page }) => {
	await page.route('https://api.open-meteo.com/**', (route) => route.fulfill({ status: 429 }));
	await chooseMunich(page);
	await expect(page.getByRole('alert')).toContainText('nimmt gerade keine weiteren Anfragen an');

	await page.unroute('https://api.open-meteo.com/**');
	await mockServices(page);
	await page.getByRole('button', { name: 'Noch einmal versuchen' }).click();
	await expect(page.getByRole('paragraph').filter({ hasText: /^Jetzt$/ })).toBeVisible();
});

test('offers a preview to apps that show shared links', async ({ request }) => {
	// Such apps read the delivered page and run no scripts.
	const html = await (await request.get('/')).text();
	const contentOf = (name: string) =>
		html.match(new RegExp(`<meta (?:property|name)="${name}" content="([^"]*)"`))?.[1];

	expect(contentOf('og:title')).toBe('Der Himmel über deinem Ort');
	expect(contentOf('og:description')).toContain('Aktuelles Wetter');
	expect(contentOf('twitter:card')).toBe('summary_large_image');
	// They would replace the shared address with that of the start page.
	expect(html).not.toMatch(/og:url|rel="canonical"/);

	const address = new URL(contentOf('og:image') ?? '');
	expect(address.origin).toBe('https://example.com');
	const image = await request.get(address.pathname);
	expect(image.headers()['content-type']).toBe('image/jpeg');
	// WhatsApp ignores larger images.
	expect((await image.body()).length).toBeLessThan(600_000);
});

test('links the legal pages and leads back to the weather', async ({ page }) => {
	for (const name of ['Impressum', 'Datenschutz']) {
		await page.getByRole('link', { name, exact: true }).click();
		await expect(page.getByRole('heading', { level: 1, name })).toBeVisible();
		await expect(page).toHaveTitle(`${name} · Kochelmannwetter`);
		await page.getByRole('link', { name: 'Zurück zum Wetter' }).click();
		await expect(page.getByRole('heading', { name: 'Welches Wetter' })).toBeVisible();
	}
});

test('links the source code', async ({ page }) => {
	await expect(page.getByRole('link', { name: 'Open Source auf GitHub' })).toHaveAttribute(
		'href',
		/^https:\/\/github\.com\//
	);
});

test('keeps the details of the operator out of search engines', async ({ request }) => {
	for (const path of ['/impressum', '/datenschutz', '/impressum/__data.json']) {
		const response = await request.get(path);
		expect(response.ok()).toBe(true);
		expect(response.headers()['x-robots-tag']).toBe('noindex');
	}
});

test('keeps the chosen theme on the legal pages', async ({ page }) => {
	await page.getByRole('button', { name: 'Dunkles Design' }).click();
	await page.getByRole('link', { name: 'Impressum' }).click();
	await expect(page.getByRole('heading', { level: 1, name: 'Impressum' })).toBeVisible();
	await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
});

test('says so when the details of the operator are missing', async ({ page }) => {
	test.skip(!!process.env.LEGAL_NAME, 'This build knows the operator');
	for (const path of ['/impressum', '/datenschutz']) {
		await page.goto(path);
		await expect(page.getByText('Diese Angaben sind unvollständig.')).toBeVisible();
	}
});

test('uses the location of the device', async ({ page, context }) => {
	await context.grantPermissions(['geolocation']);
	await context.setGeolocation({ latitude: 48.13743, longitude: 11.57549 });
	const request = page.waitForRequest('https://api.open-meteo.com/**');
	await page.getByRole('button', { name: 'Ort suchen' }).first().click();
	await page.getByRole('button', { name: 'Meinen Standort verwenden' }).click();
	expect(new URL((await request).url()).searchParams.get('latitude')).toBe('48.14');
	await expect(page.getByRole('button', { name: 'Mein Standort' })).toBeVisible();
});

test('moves the sky unless the system or the user reduces motion', async ({ page }) => {
	await expect(page.getByRole('button', { name: 'Bewegung starten' })).toBeVisible();
	await page.emulateMedia({ reducedMotion: 'no-preference' });
	await page.getByRole('button', { name: 'Bewegung anhalten' }).click();
	await expect(page.getByRole('button', { name: 'Bewegung starten' })).toBeVisible();
});

test('keeps the focus when a dialog closes and when a retry ends', async ({ page }) => {
	await page.route('https://api.open-meteo.com/**', (route) => route.fulfill({ status: 500 }));
	await chooseMunich(page);
	await expect(page.getByRole('button', { name: 'Ort suchen' })).toBeFocused();

	await page.getByRole('button', { name: 'Noch einmal versuchen' }).press('Enter');
	await expect(page.getByRole('heading', { name: 'Kein Wetter für München' })).toBeFocused();

	await mockServices(page);
	await page.getByRole('button', { name: 'Noch einmal versuchen' }).press('Enter');
	await expect(page.getByRole('heading', { name: 'Wetter in München' })).toBeFocused();
	await expect(page.getByText('Wetter in München ist geladen')).toBeAttached();
});

test('selects the place that was typed, even if Enter comes before the results', async ({
	page
}) => {
	await page.route('https://geocoding-api.open-meteo.com/**', (route) => {
		const name = new URL(route.request().url()).searchParams.get('name');
		return route.fulfill({
			json: name === 'Ulm' ? { results: [{ ...places.results[0], id: 1, name: 'Ulm' }] } : places
		});
	});
	await page.getByRole('button', { name: 'Ort suchen' }).first().click();
	const field = page.getByLabel('Ort oder Postleitzahl');
	await field.fill('München');
	await expect(page.getByRole('button', { name: /München.*Bayern/ }).first()).toBeVisible();
	await field.fill('Ulm');
	await field.press('Enter');
	await expect(page).toHaveTitle('Ulm · Kochelmannwetter');
});

test('shows the gradient while the browser has taken the graphics away', async ({ page }) => {
	const canvas = page.locator('canvas');
	await expect(canvas).toHaveCSS('opacity', '1');
	const extension = await canvas.evaluateHandle((element: HTMLCanvasElement) =>
		element.getContext('webgl2')?.getExtension('WEBGL_lose_context')
	);
	await extension.evaluate((it) => it?.loseContext());
	await expect(canvas).toHaveCSS('opacity', '0');
	await extension.evaluate((it) => it?.restoreContext());
	await expect(canvas).toHaveCSS('opacity', '1');
});

test('connects early only for visitors who have chosen a place', async ({ page }) => {
	const preconnect = page.locator('link[rel="preconnect"]');
	await expect(preconnect).toHaveCount(0);
	await chooseMunich(page);
	await expect(page).toHaveTitle('München · Kochelmannwetter');
	await page.reload();
	await expect(preconnect).toHaveAttribute('href', 'https://api.open-meteo.com');
	await page.goto('/datenschutz');
	await expect(preconnect).toHaveCount(0);
});
