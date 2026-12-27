/** Merges the coverage of unit and browser tests. Fails if too few lines ran. */
import { glob, readFile } from 'node:fs/promises';
import path from 'node:path';
import istanbul, { type CoverageMapData } from 'istanbul-lib-coverage';
import { createContext } from 'istanbul-lib-report';
import reports from 'istanbul-reports';
import { BROWSER_COVERAGE, CLIENT, toSources } from './coverage.ts';

const MINIMUM_LINES = 90;
const SOURCE = path.resolve('src') + path.sep;

const map = istanbul.createCoverageMap();
const recorded = ['coverage/coverage-final.json', `${BROWSER_COVERAGE}/*.json`];
for await (const file of glob(recorded)) {
	map.merge(JSON.parse(await readFile(file, 'utf8')) as CoverageMapData);
}
// Code of the app that no test ever loads counts as well.
for await (const file of glob(`${CLIENT}/_app/**/*.js`)) {
	const unused = await toSources(file);
	unused.filter((source) => !map.files().includes(source));
	map.merge(unused);
}
map.filter(
	(file) =>
		file.startsWith(SOURCE) && /\.(ts|svelte)$/.test(file) && !/\.(spec|e2e)\.ts$/.test(file)
);

const context = createContext({ dir: 'coverage/report', coverageMap: map });
reports.create('text').execute(context);
reports.create('html').execute(context);

const { pct } = map.getCoverageSummary().lines;
const passed = pct >= MINIMUM_LINES;
console.log(`${pct} % of the lines are covered, ${MINIMUM_LINES} % are required.`);
if (!passed) {
	if (process.env.CI) console.log(`::error title=Coverage::Only ${pct} % of the lines are covered`);
	process.exitCode = 1;
}
