import assert from 'node:assert/strict';
import { test } from 'node:test';
import { describe, PHOTO_CODES } from '../src/lib/problems.ts';
import { readConfig } from '../src/lib/server/config.ts';
import { newKey } from '../src/lib/server/store.ts';
import { names, ofPhotos, photos } from '../src/lib/words.ts';

test('Polish counts', () => {
	const expected = {
		0: 'zdjęć',
		1: 'zdjęcie',
		2: 'zdjęcia',
		4: 'zdjęcia',
		5: 'zdjęć',
		12: 'zdjęć',
		14: 'zdjęć',
		21: 'zdjęć',
		22: 'zdjęcia',
		100: 'zdjęć',
		112: 'zdjęć',
		104: 'zdjęcia'
	};
	for (const [n, word] of Object.entries(expected)) assert.equal(photos(Number(n)), `${n} ${word}`);
	assert.equal(ofPhotos(1), 'z 1 zdjęcia');
	assert.equal(ofPhotos(3), 'z 3 zdjęć');
	assert.equal(
		names(['a.jpg', 'b.jpg', 'c.jpg', 'd.jpg', 'e.jpg']),
		'a.jpg, b.jpg, c.jpg i 2 więcej'
	);
	assert.ok(names(['x'.repeat(300)]).length < 45);
});

test('every refusal has words, with the real limits', () => {
	const limits = { photos: 100, photoMb: 25, linkMb: 1024, demo: false };
	for (const code of PHOTO_CODES) {
		const { what, help } = describe(code, limits);
		assert.ok(what && help);
	}
	assert.match(describe('too-big', limits).help, /25 MB/);
	assert.match(describe('link-full', limits).help, /1 GB/);
});

test('a wrong setting stops the start; keys are long and do not repeat', () => {
	assert.throws(() => readConfig({ PHOTO_MB: 'dużo' }), /PHOTO_MB/);
	assert.throws(() => readConfig({ LINK_PHOTOS: '-1' }), /LINK_PHOTOS/);
	assert.equal(readConfig({ TOTAL_MB: '' }).limits.totalBytes, 10 * 1024 ** 3);
	const keys = new Set(Array.from({ length: 1000 }, newKey));
	assert.equal(keys.size, 1000);
	for (const key of keys) assert.match(key, /^([2-9a-hjkmnp-z]{4}-){2}[2-9a-hjkmnp-z]{4}$/);
});
