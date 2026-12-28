import * as retro from '#lib/retro/index.ts';
import type { PageLoad } from './$types';

/** Imported here, so that only this page loads the code and the font of the retro look. */
export const load: PageLoad = () => ({ retro });
