import { expect, type Page } from '@playwright/test';
import airQuality from '../lib/weather/fixtures/air-quality-munich.json' with { type: 'json' };
import alerts from '../lib/weather/fixtures/alerts-munich.json' with { type: 'json' };
import forecast from '../lib/weather/fixtures/forecast-munich.json' with { type: 'json' };
import places from '../lib/weather/fixtures/places-muenchen.json' with { type: 'json' };

/** Answers all weather services with recorded responses. Nothing leaves the test. */
export async function mockServices(page: Page) {
	await page.clock.setFixedTime('2026-12-27T15:50:00Z');
	await page.route('https://geocoding-api.open-meteo.com/**', (route) =>
		route.fulfill({ json: places })
	);
	await page.route('https://api.open-meteo.com/**', (route) => route.fulfill({ json: forecast }));
	await page.route('https://air-quality-api.open-meteo.com/**', (route) =>
		route.fulfill({ json: airQuality })
	);
	await page.route('https://api.brightsky.dev/**', (route) => route.fulfill({ json: alerts }));
}

export async function chooseMunich(page: Page) {
	// The prerendered page only has this heading. Its buttons do nothing until the app has started.
	await expect(page.getByRole('heading', { name: 'Kochelmannwetter' })).toHaveCount(0);
	await page.getByRole('button', { name: 'Ort suchen' }).first().click();
	await page.getByLabel('Ort oder Postleitzahl').fill('München');
	await page
		.getByRole('button', { name: /München.*Bayern/ })
		.first()
		.click();
}
