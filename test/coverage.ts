import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import type { Page } from '@playwright/test';
import { convert } from 'ast-v8-to-istanbul';
import istanbul, { type CoverageMap } from 'istanbul-lib-coverage';
import { parseAst } from 'vite';

type SourceMap = Parameters<typeof convert>[0]['sourceMap'];
type JSCoverage = Awaited<ReturnType<Page['coverage']['stopJSCoverage']>>;
type Functions = JSCoverage[number]['functions'];

/** The built app, with source maps. */
export const CLIENT = path.resolve('.svelte-kit/output/client');
export const BROWSER_COVERAGE = path.resolve('coverage/browser');

/** Translates the coverage of a built file to its sources. Without functions, nothing in it ran. */
export async function toSources(file: string, functions?: Functions): Promise<CoverageMap> {
	// Only a file without any code of the app has no source map.
	if (!existsSync(`${file}.map`)) return istanbul.createCoverageMap();
	const code = await readFile(file, 'utf8');
	const nothing: Functions = [
		{
			functionName: '',
			isBlockCoverage: true,
			ranges: [{ startOffset: 0, endOffset: code.length, count: 0 }]
		}
	];
	return istanbul.createCoverageMap(
		await convert({
			code,
			sourceMap: JSON.parse(await readFile(`${file}.map`, 'utf8')) as SourceMap,
			ast: parseAst(code),
			coverage: { url: pathToFileURL(file).href, functions: functions ?? nothing }
		})
	);
}
