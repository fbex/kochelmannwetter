import { defineConfig } from '@playwright/test';

export default defineConfig({
	webServer: { command: 'npm run build && npm run preview', port: 4173 },
	use: {
		baseURL: 'http://localhost:4173',
		locale: 'de-DE',
		timezoneId: 'Europe/Berlin',
		// Set this where a browser is already installed. Playwright uses its own by default.
		launchOptions: { executablePath: process.env.CHROMIUM_PATH }
	},
	testMatch: '**/*.e2e.{ts,js}'
});
