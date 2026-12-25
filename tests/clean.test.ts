import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { test } from 'node:test';
import sharp from 'sharp';
import { checkPhoto } from '../src/lib/server/check.ts';
import { Refusal } from '../src/lib/server/refusal.ts';
import { phonePhoto } from './helpers.ts';

const pixels = (b: Buffer) => sharp(b).raw().toBuffer();
const code = (expected: string) => (e: unknown) => e instanceof Refusal && e.code === expected;
const noise = (width = 200, height = 150) =>
	sharp(randomBytes(width * height * 3), { raw: { width, height, channels: 3 } });

test('JPEG: the place and the phone are gone, every pixel is the same', async () => {
	const raw = await phonePhoto();
	assert.ok((await sharp(raw).metadata()).exif, 'the test photo has EXIF');
	assert.ok(raw.includes('Zielony parapet 7'));
	const { photo, format } = await checkPhoto(raw);
	assert.equal(format, 'jpeg');
	assert.equal((await sharp(photo).metadata()).exif, undefined);
	assert.ok(!photo.includes('Zielony parapet 7'));
	assert.deepEqual(await pixels(photo), await pixels(raw));
});

test('JPEG: a photo taken with the phone upright stays upright', async () => {
	const raw = await phonePhoto(400, 300, 6);
	const { photo, thumbnail, width, height } = await checkPhoto(raw);
	const meta = await sharp(photo).metadata();
	assert.equal(meta.orientation, 6);
	assert.equal(meta.exif!.length, 32, 'the orientation and nothing else');
	assert.deepEqual([width, height], [300, 400]);
	const small = await sharp(thumbnail).metadata();
	assert.ok(small.height > small.width);
});

test('JPEG: what is behind the end of the picture goes (a film, a second photo with its own GPS)', async () => {
	const raw = await phonePhoto();
	const { photo } = await checkPhoto(
		Buffer.concat([raw, await phonePhoto(), Buffer.from('ftypmp42')])
	);
	assert.deepEqual(photo.subarray(-2), Buffer.from([0xff, 0xd9]));
	assert.ok(!photo.includes('Zielony parapet 7') && !photo.includes('ftypmp42'));
	assert.deepEqual(await pixels(photo), await pixels(raw));
});

test('JPEG: progressive, with a colour profile and restart markers', async () => {
	const raw = await noise()
		.withIccProfile('p3')
		.jpeg({ progressive: true })
		.withExifMerge({ IFD0: { Model: 'Zielony parapet 7' } })
		.toBuffer();
	const { photo } = await checkPhoto(raw);
	const [before, after] = await Promise.all([sharp(raw).metadata(), sharp(photo).metadata()]);
	assert.ok(before.icc && after.icc);
	assert.deepEqual(after.icc, before.icc);
	assert.equal(after.exif, undefined);
	assert.deepEqual(await pixels(photo), await pixels(raw));
});

test('PNG and WebP: the same', async () => {
	const exif = { IFD0: { Model: 'Zielony parapet 7' }, IFD3: { GPSLatitudeRef: 'N' } };
	const files = {
		png: await noise().png().withExif(exif).toBuffer(),
		webp: await noise().webp({ quality: 80 }).withExif(exif).toBuffer()
	};
	for (const [format, raw] of Object.entries(files)) {
		assert.ok((await sharp(raw).metadata()).exif, format);
		const { photo } = await checkPhoto(raw);
		const after = await sharp(photo).metadata();
		assert.equal(after.format, format);
		assert.equal(after.exif, undefined, format);
		assert.ok(!photo.includes('Zielony parapet 7'), format);
		assert.deepEqual(await pixels(photo), await pixels(raw), format);
	}
});

test('files that only say they are photos', async () => {
	const photo = await phonePhoto();
	const bad: Record<string, Buffer> = {
		pdf: Buffer.from('%PDF-1.7 cennik'),
		svg: Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="9" height="9"/>'),
		'a JPEG header, then a script': Buffer.concat([
			photo.subarray(0, 4),
			Buffer.from('<script>alert(1)</script>'.repeat(50))
		]),
		'half of a photo': photo.subarray(0, photo.length / 2),
		'three bytes': photo.subarray(0, 3),
		empty: Buffer.alloc(0),
		'a PNG header alone': Buffer.from('\x89PNG\r\n\x1a\n', 'latin1'),
		'a WebP header alone': Buffer.from('RIFF\xff\xff\xff\x7fWEBPVP8 ', 'latin1')
	};
	for (const [name, file] of Object.entries(bad)) {
		await assert.rejects(checkPhoto(file), code('not-a-photo'), name);
	}
	await assert.rejects(
		checkPhoto(Buffer.from('\0\0\0\x18ftypheic\0\0\0\0', 'latin1')),
		code('heic')
	);
});

test('a small file that would unpack into gigabytes is not unpacked', async () => {
	const bomb = await sharp({
		create: { width: 12000, height: 10000, channels: 3, background: '#234d3a' }
	})
		.png({ compressionLevel: 9 })
		.toBuffer();
	assert.ok(bomb.length < 2_000_000);
	await assert.rejects(checkPhoto(bomb), code('too-many-pixels'));
});

test('damaged photos never crash the check', async () => {
	const files = [
		await phonePhoto(80, 60),
		await noise(80, 60).png().toBuffer(),
		await noise(80, 60).webp().toBuffer()
	];
	for (let i = 0; i < 300; i++) {
		const file = Buffer.from(files[i % 3]);
		for (let n = 0; n < 5; n++)
			file[4 + ((i * 7919 + n * 104729) % (file.length - 4))] = (i * 31 + n) % 256;
		await checkPhoto(file).catch((e) => assert.ok(e instanceof Refusal, String(e)));
	}
});
