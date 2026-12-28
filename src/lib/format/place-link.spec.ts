import { describe, expect, it } from 'vitest';
import { placeHash, placeIdFromHash } from './place-link.ts';

describe('placeHash', () => {
	it.each([
		['Stuttgart', '#stuttgart-1'],
		['Garmisch-Partenkirchen', '#garmisch-partenkirchen-1'],
		['Bad Tölz', '#bad-toelz-1'],
		['Gießen', '#giessen-1'],
		['Orléans', '#orleans-1'],
		["L'Aquila", '#l-aquila-1'],
		['東京', '#1']
	])('turns %s into %s', (name, hash) => {
		expect(placeHash({ id: '1', name })).toBe(hash);
	});

	it('never creates an address for the location of the device', () => {
		expect(placeHash({ id: 'here', name: 'Mein Standort' })).toBeNull();
	});
});

describe('placeIdFromHash', () => {
	it.each([
		['#stuttgart-2825297', '2825297'],
		['#bad-toelz-2953371', '2953371'],
		['#2825297', '2825297'],
		['#stuttgart', null],
		['#stuttgart2825297', null],
		['#stuttgart-2825297-', null],
		['', null]
	])('reads %j as %j', (hash, id) => {
		expect(placeIdFromHash(hash)).toBe(id);
	});
});
