import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { mkdir, readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { test } from 'node:test';
import sharp from 'sharp';
import { newDemo } from '../src/lib/server/demo.ts';
import type { Inbox } from '../src/lib/server/inbox.ts';
import type { Link } from '../src/lib/server/store.ts';
import { create, head, patch, remove } from '../src/lib/server/tus.ts';
import { metadata, newInbox, newLink, phonePhoto, sha, tusRequest } from './helpers.ts';

const DAY = 86400_000;
const files = (inbox: Inbox, link: Link) =>
	readdir(join(inbox.config.dataDir, 'photos', String(link.id))).catch(() => [] as string[]);
const problem = async (r: Response) => `${r.status} ${(await r.json()).error}`;

/** POST: the address and where to start from */
async function announce(inbox: Inbox, link: Link, photo: Buffer, part = 0, name?: string) {
	const { id } = inbox.store.parts(link.id)[part];
	const response = await create(
		inbox,
		link.key,
		tusRequest('POST', {
			'upload-length': String(photo.length),
			'upload-metadata': metadata(id, sha(photo), name)
		})
	);
	return {
		response,
		id: response.headers.get('location')?.split('/').at(-1) ?? '',
		offset: Number(response.headers.get('upload-offset'))
	};
}
const send = (inbox: Inbox, link: Link, id: string, offset: number, body: BodyInit) =>
	patch(
		inbox,
		link.key,
		id,
		tusRequest(
			'PATCH',
			{ 'content-type': 'application/offset+octet-stream', 'upload-offset': String(offset) },
			body
		)
	);
const bytes = (b: Buffer) => new Uint8Array(b);

test('a photo in pieces, with a restart of the server in between', async () => {
	let inbox = await newInbox();
	const link = newLink(inbox);
	const photo = await phonePhoto();
	const { response, id, offset } = await announce(inbox, link, photo, 0, 'IMG_2031.jpg');
	assert.equal(response.status, 201);
	assert.equal(offset, 0);
	const half = Math.floor(photo.length / 2);
	const first = await send(inbox, link, id, 0, bytes(photo.subarray(0, half)));
	assert.equal(first.status, 204);
	assert.equal(first.headers.get('upload-offset'), String(half));

	inbox = await newInbox({}, inbox.config.dataDir);
	// The page was closed and the same photo chosen again: the same upload, from where it stopped
	const again = await announce(inbox, link, photo, 0, 'IMG_2031.jpg');
	assert.deepEqual([again.id, again.offset], [id, half]);
	const last = await send(inbox, link, id, half, bytes(photo.subarray(half)));
	assert.equal(last.headers.get('upload-offset'), String(photo.length));
	assert.deepEqual((await files(inbox, link)).sort(), [`${id}.jpeg`, `${id}.thumb.webp`]);
	assert.equal(inbox.store.parts(link.id)[0].ready, 1);

	// And once more after it has arrived: nothing to send
	assert.equal((await announce(inbox, link, photo)).offset, photo.length);
	const state = await head(inbox, link.key, id, tusRequest('HEAD'));
	assert.equal(state.headers.get('upload-offset'), String(photo.length));
	assert.equal(state.headers.get('cache-control'), 'no-store');
});

test('a connection that broke: what arrived counts, and a newer request takes over', async () => {
	const inbox = await newInbox();
	const link = newLink(inbox);
	const photo = await phonePhoto();
	const { id } = await announce(inbox, link, photo);
	const broken = new ReadableStream({
		pull(c) {
			if (!c.desiredSize) return;
			c.enqueue(bytes(photo.subarray(0, 1000)));
			c.error(new Error('connection reset'));
		}
	});
	await send(inbox, link, id, 0, broken);
	const offset = Number(
		(await head(inbox, link.key, id, tusRequest('HEAD'))).headers.get('upload-offset')
	);
	assert.ok(offset === 0 || offset === 1000);

	// The server still waits for a phone that is gone
	let sent = false;
	const silent = new ReadableStream({
		pull(c) {
			if (!sent) c.enqueue(bytes(photo.subarray(offset, offset + 500)));
			sent = true;
			return new Promise(() => {});
		}
	});
	const hanging = send(inbox, link, id, offset, silent);
	await new Promise((r) => setTimeout(r, 50));
	const late = await send(inbox, link, id, offset, bytes(photo.subarray(offset)));
	assert.equal(await problem(late), '409 wrong-offset');
	assert.equal((await hanging).headers.get('upload-offset'), String(offset + 500));
	const rest = await send(inbox, link, id, offset + 500, bytes(photo.subarray(offset + 500)));
	assert.equal(rest.headers.get('upload-offset'), String(photo.length));
	const saved = await readFile(join(inbox.config.dataDir, 'photos', String(link.id), `${id}.jpeg`));
	assert.deepEqual(await sharp(saved).raw().toBuffer(), await sharp(photo).raw().toBuffer());
});

test('the protocol: version, type, offsets, and never more than announced', async () => {
	const inbox = await newInbox();
	const link = newLink(inbox);
	const photo = await phonePhoto();
	const { id } = await announce(inbox, link, photo);
	const old = await head(inbox, link.key, id, tusRequest('HEAD', { 'tus-resumable': '0.2.0' }));
	assert.equal(old.status, 412);
	assert.equal(old.headers.get('tus-version'), '1.0.0');
	const type = tusRequest('PATCH', { 'content-type': 'image/jpeg', 'upload-offset': '0' }, 'x');
	assert.equal((await patch(inbox, link.key, id, type)).status, 415);
	assert.equal(await problem(await send(inbox, link, id, 5, 'x')), '409 wrong-offset');
	const more = Buffer.concat([photo, Buffer.from('more')]);
	assert.equal(await problem(await send(inbox, link, id, 0, bytes(more))), '413 too-big');
	for (const header of ['', '-1', '1.5', 'x', '0']) {
		const request = tusRequest('POST', {
			'upload-length': header,
			'upload-metadata': metadata(inbox.store.parts(link.id)[0].id, 'a'.repeat(64))
		});
		assert.equal(await problem(await create(inbox, link.key, request)), '400 bad-request', header);
	}
});

test('a file that is not a photo, or not the announced one, leaves nothing behind', async () => {
	const inbox = await newInbox();
	const link = newLink(inbox);
	const pdf = Buffer.from('%PDF-1.7 cennik');
	const a = await announce(inbox, link, pdf, 0, 'cennik.pdf');
	assert.equal(await problem(await send(inbox, link, a.id, 0, bytes(pdf))), '422 not-a-photo');
	const photo = await phonePhoto();
	const b = await announce(inbox, link, photo);
	const other = Buffer.from(photo);
	other[other.length - 10] ^= 1;
	assert.equal(await problem(await send(inbox, link, b.id, 0, bytes(other))), '460 checksum');
	assert.deepEqual(await files(inbox, link), []);
	assert.equal(inbox.store.photosOf(link.id).length, 0);
});

test('one link knows nothing of another', async () => {
	const inbox = await newInbox();
	const [mine, theirs] = [newLink(inbox), newLink(inbox)];
	const photo = await phonePhoto();
	const { id } = await announce(inbox, mine, photo);
	assert.equal((await head(inbox, theirs.key, id, tusRequest('HEAD'))).status, 404);
	assert.equal(await problem(await send(inbox, theirs, id, 0, 'x')), '404 photo-not-found');
	assert.equal((await remove(inbox, theirs.key, id, tusRequest('DELETE'))).status, 404);
	assert.equal((await head(inbox, 'k7m2-xq9d-4hvt', id, tusRequest('HEAD'))).status, 404);
	const request = tusRequest('POST', {
		'upload-length': '10',
		'upload-metadata': metadata(inbox.store.parts(mine.id)[0].id, 'a'.repeat(64))
	});
	assert.equal(await problem(await create(inbox, theirs.key, request)), '400 bad-request');
	assert.equal((await remove(inbox, mine.key, id, tusRequest('DELETE'))).status, 204);
	assert.equal(inbox.store.photosOf(mine.id).length, 0);
});

test('limits count what is announced, not only what has arrived', async () => {
	const inbox = await newInbox({ LINK_PHOTOS: '2', PHOTO_MB: '1', LINK_MB: '1.5', TOTAL_MB: '2' });
	const link = newLink(inbox);
	const file = (mb: number) => Buffer.alloc(mb * 1024 * 1024, randomUUID());
	const say = async (l: Link, f: Buffer) => problem((await announce(inbox, l, f)).response);
	assert.equal(await say(link, file(1.1)), '413 too-big');
	assert.equal((await announce(inbox, link, file(0.9))).response.status, 201);
	assert.equal(await say(link, file(0.9)), '413 link-full');
	assert.equal((await announce(inbox, link, file(0.1))).response.status, 201);
	assert.equal(await say(link, file(0.1)), '413 too-many');
	const other = newLink(inbox);
	assert.equal((await announce(inbox, other, file(0.9))).response.status, 201);
	assert.equal(await say(other, file(0.5)), '507 no-space');
	// The demo has its own space, and cannot take the clients'
	const demo = newDemo(inbox, '192.0.2.1')!;
	assert.equal((await announce(inbox, demo, file(1))).response.status, 201);
	const full = await newInbox({ MIN_FREE_MB: '1000000000' });
	assert.equal(
		await problem((await announce(full, newLink(full), file(0.1))).response),
		'507 no-space'
	);
	assert.equal(await full.hasRoom(), false);
});

test('a link expires, then goes with its photos', async () => {
	const inbox = await newInbox();
	const link = newLink(inbox, 14);
	const photo = await phonePhoto();
	const { id } = await announce(inbox, link, photo);
	await send(inbox, link, id, 0, bytes(photo));
	assert.throws(() => inbox.openLink(link.key, Date.now() + 14 * DAY), { code: 'link-expired' });
	await inbox.sweep(Date.now() + 43 * DAY);
	assert.equal((await files(inbox, link)).length, 2);
	await inbox.sweep(Date.now() + 44 * DAY + 1000);
	assert.equal(inbox.store.link(link.key), undefined);
	assert.deepEqual(await readdir(join(inbox.config.dataDir, 'photos')), []);
	// A number is never given to another link, whose photos would land in the same directory
	assert.ok(newLink(inbox).id > link.id);
});

test('the sweep: unfinished photos after a day, whole ones that were not checked, orphans', async () => {
	const inbox = await newInbox();
	const link = newLink(inbox);
	const [half, whole] = [await phonePhoto(), await phonePhoto()];
	const a = await announce(inbox, link, half);
	await send(inbox, link, a.id, 0, bytes(half.subarray(0, 100)));
	const b = await announce(inbox, link, whole);
	const { writeFile } = await import('node:fs/promises');
	await writeFile(join(inbox.config.dataDir, 'photos', String(link.id), `${b.id}.part`), whole);
	await mkdir(join(inbox.config.dataDir, 'photos', '999'));
	await inbox.sweep();
	await inbox.sweepOrphans();
	assert.equal(inbox.store.parts(link.id)[0].ready, 1);
	assert.deepEqual(await readdir(join(inbox.config.dataDir, 'photos')), [String(link.id)]);
	await inbox.sweep(Date.now() + DAY);
	assert.deepEqual(
		inbox.store.photosOf(link.id).map((p) => p.id),
		[b.id]
	);
	await inbox.deletePhotos(link);
	assert.deepEqual(await files(inbox, link), []);
});

test('names from phones are safe as names of files', async () => {
	const inbox = await newInbox();
	const link = newLink(inbox);
	const names = ['../../etc/passwd', 'Łąka nad stawem.jpg', '\u0000\n', 'a'.repeat(500) + '.jpg'];
	for (const name of names) await announce(inbox, link, await phonePhoto(20, 20), 0, name);
	const saved = inbox.store.photosOf(link.id).map((p) => p.name);
	assert.ok(saved.every((n) => n && n.length <= 120 && !/[/\\\n]/.test(n)));
	assert.ok(saved.includes('Łąka nad stawem.jpg'));
	assert.ok(saved.includes('zdjecie'));
});

test('the demo: a quarter of an hour, and a few an hour from one address', async () => {
	const inbox = await newInbox({ DEMO_PER_HOUR: '2' });
	const now = Date.now();
	const demo = newDemo(inbox, '192.0.2.7', now)!;
	assert.equal(demo.deleteAt - now, 15 * 60_000);
	assert.ok(newDemo(inbox, '192.0.2.7', now));
	assert.equal(newDemo(inbox, '192.0.2.7', now), null);
	assert.ok(newDemo(inbox, '192.0.2.8', now));
	assert.ok(newDemo(inbox, '192.0.2.7', now + 3600_001));
	await inbox.sweep(now + 15 * 60_000);
	assert.equal(inbox.store.link(demo.key), undefined);
});
