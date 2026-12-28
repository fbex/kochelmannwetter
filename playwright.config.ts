import { defineConfig } from '@playwright/test';

const ci = !!process.env.CI;

export default defineConfig({
	// CI builds in a step of its own, so that a broken build is easy to tell from a failing test.
	webServer: {
		command: ci ? 'npm run preview' : 'npm run build && npm run preview',
		port: 4173,
		// Read by the build. The workflow sets the same value.
		env: { SITE_ORIGIN: 'https://example.com' }
	},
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
		// The sky stands still. Without a graphics card, the processor draws it, and the constant
		// load once delayed the page for so long that tests failed on slow machines.
		contextOptions: { reducedMotion: 'reduce' },
		trace: 'on-first-retry',
		// Only the offline tests need it. Elsewhere every page load would fill its cache.
		serviceWorkers: 'block',
		// Set this where a browser is already installed. Playwright uses its own by default.
		launchOptions: { executablePath: process.env.CHROMIUM_PATH }
	},
	testMatch: '**/*.e2e.{ts,js}'
});
