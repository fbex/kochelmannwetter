import { defineConfig } from 'cf/config';

// Static files only, so there is no entrypoint. See docs/deployment.md.
export default defineConfig({
	worker: {
		name: 'kochelmannwetter',
		compatibilityDate: '2026-12-17'
	}
});
