import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { test as base } from '@playwright/test';
import istanbul from 'istanbul-lib-coverage';
import { BROWSER_COVERAGE, CLIENT, toSources } from './coverage.ts';

export { expect, type Page } from '@playwright/test';

/** Playwright's test. With COVERAGE set, it also records which lines of the app run. */
export const test = base.extend<{ coverage: void }>({
	coverage: [
		async ({ page }, use, { testId }) => {
			if (!process.env.COVERAGE) {
				await use();
				return;
			}

			const map = istanbul.createCoverageMap();
			const collect = async () => {
				for (const { url, functions } of await page.coverage.stopJSCoverage()) {
					const { pathname } = new URL(url);
					if (!pathname.startsWith('/_app/')) continue;
					map.merge(await toSources(path.join(CLIENT, pathname), functions));
				}
			};

			// A reload discards what was recorded before it, so collect that first.
			const reload = page.reload.bind(page);
			page.reload = async (options) => {
				await collect();
				await page.coverage.startJSCoverage();
				return reload(options);
			};

			await page.coverage.startJSCoverage();
			await use();
			await collect();
			await mkdir(BROWSER_COVERAGE, { recursive: true });
			await writeFile(path.join(BROWSER_COVERAGE, `${testId}.json`), JSON.stringify(map));
		},
		{ auto: true }
	]
});
