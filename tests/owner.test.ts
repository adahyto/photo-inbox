import assert from 'node:assert/strict';
import { readdirSync, readlinkSync } from 'node:fs';
import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { test } from 'node:test';
import yauzl from 'yauzl';
import { readNewLink } from '../src/lib/new-link.ts';
import { endOfDay } from '../src/lib/server/dates.ts';
import { newDemo } from '../src/lib/server/demo.ts';
import type { Inbox } from '../src/lib/server/inbox.ts';
import type { Link } from '../src/lib/server/store.ts';
import { zipOf, zipPaths } from '../src/lib/server/zip.ts';
import { newInbox, phonePhoto, sha } from './helpers.ts';

const DAY = 86400_000;

async function deliver(inbox: Inbox, link: Link, part: number, name: string, photo: Buffer) {
	const { id: partId } = inbox.store.parts(link.id)[part];
	const { id } = await inbox.announce(link, {
		partId,
		sha256: sha(photo),
		name,
		size: photo.length
	});
	await inbox.append(link, id, 0, new Blob([new Uint8Array(photo)]).stream(), photo.length);
	return inbox.photo(link, id);
}

function unzip(zip: Buffer): Promise<Record<string, Buffer>> {
	return new Promise((resolve, reject) => {
		const files: Record<string, Buffer> = {};
		yauzl.fromBuffer(zip, { lazyEntries: true, strictFileNames: true }, (error, file) => {
			if (error) return reject(error);
			file.on('error', reject).on('end', () => resolve(files));
			file.on('entry', (entry) => {
				file.openReadStream(entry, async (error, stream) => {
					if (error) return reject(error);
					files[entry.fileName] = Buffer.concat(await stream.toArray());
					file.readEntry();
				});
			});
			file.readEntry();
		});
	});
}
const openFiles = (dir: string) =>
	readdirSync('/proc/self/fd').filter((fd) => {
		try {
			return readlinkSync(`/proc/self/fd/${fd}`).startsWith(join(dir, 'photos'));
		} catch {
			return false;
		}
	}).length;

test('the ZIP: a directory for each part, every byte of every photo, the announced size', async () => {
	const inbox = await newInbox();
	const link = inbox.newLink(
		'Domki nad jeziorem',
		[
			{ name: 'Jezioro i pomost', hint: '' },
			{ name: 'Łazienka', hint: '' }
		],
		14
	);
	await deliver(inbox, link, 0, 'IMG_1.jpg', await phonePhoto());
	await deliver(inbox, link, 0, 'img_1.JPG', await phonePhoto());
	await deliver(inbox, link, 1, 'Łąka.jpeg', await phonePhoto());
	const { readFile } = await import('node:fs/promises');
	const { body, size } = await zipOf(inbox, link);
	assert.equal(inbox.store.clientLink(link.id)!.downloadedAt, null);
	const zip = Buffer.from(await new Response(body).arrayBuffer());
	assert.equal(zip.length, size);
	const files = await unzip(zip);
	assert.deepEqual(Object.keys(files).sort(), [
		'1 Jezioro i pomost/IMG_1.jpg',
		'1 Jezioro i pomost/img_1 (2).jpg',
		'2 Łazienka/Łąka.jpg'
	]);
	const stored = await Promise.all(
		inbox.store.photosOf(link.id).map(async (p) => sha(await readFile(inbox.fileOf(p))))
	);
	assert.deepEqual(Object.values(files).map(sha).sort(), stored.sort());
	const [summary] = inbox.store.clientLinks();
	assert.ok(summary.downloadedAt! >= summary.lastReadyAt!);
	assert.deepEqual([summary.ready, summary.unfinished], [3, 0]);
});

test('a download stopped halfway: the file is closed and the ZIP does not count as downloaded', async () => {
	const inbox = await newInbox();
	const link = inbox.newLink('Domki', [{ name: 'Pomost', hint: '' }], 7);
	const photo = await deliver(inbox, link, 0, 'a.jpg', await phonePhoto());
	// Larger than any buffer on the way
	await writeFile(inbox.fileOf(photo), Buffer.alloc(20_000_000));
	const { body } = await zipOf(inbox, link);
	const reader = body.getReader();
	await reader.read();
	await reader.read();
	await reader.cancel();
	await new Promise((r) => setTimeout(r, 100));
	assert.equal(openFiles(inbox.config.dataDir), 0);
	assert.equal(inbox.store.clientLink(link.id)!.downloadedAt, null);
});

test('names in the ZIP never leave their directory', () => {
	const parts = Array.from({ length: 10 }, (_, i) => ({
		id: i,
		name: i ? `Pokój ${i}` : '../Dom / ogród'
	}));
	const names = ['../../x.jpg', '..', '.jpg', 'a.b.jpg', 'CON.jpg', 'kropka..jpg'];
	const paths = zipPaths(
		parts,
		names.map((name) => ({ partId: 0, name, format: 'jpeg' }))
	);
	for (const path of paths) {
		assert.match(path, /^01 [^/]+\/[^/]+\.jpg$/);
		assert.ok(!path.split('/').some((s) => s === '..' || s === '.'), path);
	}
	assert.equal(new Set(paths).size, paths.length);
});

test('the owner sees the links of clients, never a demo', async () => {
	const inbox = await newInbox();
	const demo = newDemo(inbox, '192.0.2.50')!;
	const link = inbox.newLink('Domki', [{ name: 'Pomost', hint: '' }], 7);
	assert.deepEqual(
		inbox.store.clientLinks().map((l) => l.id),
		[link.id]
	);
	assert.equal(inbox.store.clientLink(demo.id), undefined);
});

test('a link lasts to the end of the day, also when the clocks change', () => {
	const at = (iso: string) => Date.parse(iso);
	assert.equal(endOfDay(at('2027-01-01T13:20:00+01:00'), 14), at('2027-01-15T23:59:00+01:00'));
	// 00:30 in Poland is still the day before in UTC
	assert.equal(endOfDay(at('2027-01-01T00:30:00+01:00'), 0), at('2027-01-01T23:59:00+01:00'));
	assert.equal(endOfDay(at('2027-03-20T12:00:00+01:00'), 14), at('2027-04-03T23:59:00+02:00'));
	assert.equal(endOfDay(at('2027-10-30T12:00:00+02:00'), 1), at('2027-10-31T23:59:00+01:00'));
	assert.equal(endOfDay(at('2027-03-27T12:00:00+01:00'), 1), at('2027-03-28T23:59:00+02:00'));
});

test('a longer link: from its own end, or from today when that has passed', async () => {
	const inbox = await newInbox();
	const now = Date.now();
	const link = inbox.newLink('Domki', [{ name: 'Pomost', hint: '' }], 7, now);
	inbox.extend(link, 14, now);
	const longer = inbox.store.clientLink(link.id)!;
	assert.equal(longer.expiresAt, endOfDay(now, 21));
	assert.equal(longer.deleteAt, endOfDay(now, 51));
	inbox.extend(longer, 14, now + 40 * DAY);
	assert.equal(inbox.store.clientLink(link.id)!.expiresAt, endOfDay(now + 40 * DAY, 14));
	assert.ok(inbox.openLink(link.key, now + 41 * DAY));
});

test('the form for a new link', () => {
	const read = (parts: string, place = 'Domki', days = '7') => readNewLink({ place, parts, days });
	assert.deepEqual(read(' Dom:  z zewnątrz, 12:00 \r\n\r\nŁazienka'), {
		ok: true,
		link: {
			place: 'Domki',
			days: 7,
			parts: [
				{ name: 'Dom', hint: 'z zewnątrz, 12:00' },
				{ name: 'Łazienka', hint: '' }
			]
		}
	});
	assert.equal(read('Dom', 'Domki', '9999').ok && 14, 14);
	const wrong = {
		empty: read(' \n '),
		'only a hint': read(': okno'),
		twice: read('Pokój\npokój: łóżko'),
		'too many': read(Array.from({ length: 21 }, (_, i) => `Pokój ${i}`).join('\n')),
		'a long name': read('x'.repeat(61)),
		'a long hint': read(`Dom:${'x'.repeat(121)}`)
	};
	for (const [name, result] of Object.entries(wrong)) assert.ok(!result.ok && result.parts, name);
	const nameless = read('Dom', '  ');
	assert.ok(!nameless.ok && nameless.place && !nameless.parts);
});
