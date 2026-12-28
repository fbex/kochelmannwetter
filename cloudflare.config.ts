import { defineConfig } from 'cf/config';

// Static files only, so there is no entrypoint. See docs/deployment.md.
export default defineConfig({
	worker: {
		name: 'kochelmannwetter',
		compatibilityDate: '2026-12-17',
		// The bot check in front of the legal pages only works on the app's own domain.
		workersDev: false,
		previewUrls: true
	}
});
