/**
 * The address of a place, for example "#stuttgart-2825297". Only the number counts, the name is
 * there for people. Everything behind "#" stays in the browser, so the host never learns the place.
 */
import type { Place } from '../weather/types.ts';

/** Null for a place that must not appear in an address: the location of the device has no number. */
export function placeHash({ id, name }: Pick<Place, 'id' | 'name'>): `#${string}` | null {
	if (!/^\d+$/.test(id)) return null;
	const readable = name
		.toLowerCase()
		.replace(/[äöüß]/g, (letter) => GERMAN_LETTERS[letter])
		.normalize('NFD')
		.replace(/\p{Mark}/gu, '')
		.replace(/[^a-z0-9]+/g, '-')
		.replace(/^-|-$/g, '');
	return readable ? `#${readable}-${id}` : `#${id}`;
}
const GERMAN_LETTERS: Record<string, string> = { ä: 'ae', ö: 'oe', ü: 'ue', ß: 'ss' };

/** The id of the place, or null if the address does not contain one. */
export const placeIdFromHash = (hash: string): string | null =>
	/^#(?:.*-)?(\d+)$/.exec(hash)?.[1] ?? null;
