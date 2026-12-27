import { defineConfig } from '@playwright/test';

const ci = !!process.env.CI;

export default defineConfig({
	// CI builds in a step of its own, so that a broken build is easy to tell from a failing test.
	webServer: { command: ci ? 'npm run preview' : 'npm run build && npm run preview', port: 4173 },
	fullyParallel: true,
	// A forgotten test.only would otherwise skip all other tests.
	forbidOnly: ci,
	// A test that only passes on the second try is reported as flaky, with a trace.
	retries: ci ? 1 : 0,
	reporter: ci ? [['github'], ['list'], ['html', { open: 'never' }]] : 'list',
	use: {
		baseURL: 'http://localhost:4173',
		locale: 'de-DE',
		timezoneId: 'Europe/Berlin',
		trace: 'on-first-retry',
		// The moving sky keeps a machine without a graphics card so busy that tests time out.
		// With reduced motion the app draws it once and then only when something changes.
		contextOptions: { reducedMotion: 'reduce' },
		// Only the offline tests need it. Elsewhere every page load would fill its cache.
		serviceWorkers: 'block',
		// Set this where a browser is already installed. Playwright uses its own by default.
		launchOptions: { executablePath: process.env.CHROMIUM_PATH }
	},
	testMatch: '**/*.e2e.{ts,js}'
});
