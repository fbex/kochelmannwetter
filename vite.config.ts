import { defineConfig } from 'vitest/config';
import adapter from '@sveltejs/adapter-cloudflare';
import { sveltekit } from '@sveltejs/kit/vite';

export default defineConfig({
	plugins: [
		sveltekit({
			compilerOptions: {
				// Force runes mode for the project, except for libraries. Can be removed in svelte 6.
				runes: ({ filename }) =>
					filename.split(/[/\\]/).includes('node_modules') ? undefined : true
			},
			// Styles inside the page save a round trip before the first paint.
			inlineStyleThreshold: 20_000,
			// Version 1 has no backend, so only static files are deployed.
			adapter: adapter({ worker: false })
		})
	],
	test: {
		expect: { requireAssertions: true },
		coverage: {
			// Only logic that runs without a browser. The browser tests cover the rest.
			include: [
				'src/lib/{format,weather}/**/*.ts',
				'src/lib/sky/{lightning,scene}.ts',
				'src/lib/retro/{dither,mood}.ts',
				'src/lib/radar/scale.ts',
				'src/lib/components/moment.ts',
				'src/lib/state/view.svelte.ts'
			],
			exclude: ['**/*.spec.ts'],
			reporter: ['text', 'html'],
			thresholds: { lines: 90 }
		},
		projects: [
			{
				extends: './vite.config.ts',
				test: {
					name: 'server',
					environment: 'node',
					include: ['src/**/*.{test,spec}.{js,ts}'],
					exclude: ['src/**/*.svelte.{test,spec}.{js,ts}']
				}
			}
		]
	}
});
