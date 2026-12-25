import { createReadStream, type ReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import { Readable } from 'node:stream';
import { ZipFile } from 'yazl';
import { safeName, type Inbox } from './inbox.ts';
import type { Link } from './store.ts';

const EXTENSION: Record<string, string> = { jpeg: 'jpg', png: 'png', webp: 'webp' };

/**
 * Paths in the ZIP: a directory for each part, in the order of the link, with the names from the sender's phone. Two
 * photos may have the same name there, also when only the case differs, which Windows and macOS do not tell apart.
 */
export function zipPaths(
	parts: { id: number; name: string }[],
	photos: { partId: number; name: string; format: string | null }[]
): string[] {
	const digits = String(parts.length).length;
	const directory = new Map(
		parts.map((p, i) => [p.id, `${String(i + 1).padStart(digits, '0')} ${safeName(p.name)}`])
	);
	const taken = new Set<string>();
	return photos.map(({ partId, name, format }) => {
		const base =
			safeName(name.replace(/\.[a-z0-9]{2,5}$/i, '')).replace(/^\.+|[. ]+$/g, '') || 'zdjecie';
		for (let n = 1; ; n++) {
			const path = `${directory.get(partId)}/${base}${n > 1 ? ` (${n})` : ''}.${EXTENSION[format!]}`;
			const key = path.toLowerCase();
			if (taken.has(key)) continue;
			taken.add(key);
			return path;
		}
	});
}

/** All photos of a link as one ZIP, made while it is being sent: nothing is written to the disk */
export async function zipOf(inbox: Inbox, link: Link, now = Date.now()) {
	const photos = inbox.store.photosOf(link.id).filter((p) => p.readyAt);
	const paths = zipPaths(inbox.store.parts(link.id), photos);
	const zip = new ZipFile();
	let reading: ReadStream | undefined;
	const output = zip.outputStream as Readable;
	zip.on('error', (e) => output.destroy(e as Error));
	for (const [i, photo] of photos.entries()) {
		const file = inbox.fileOf(photo);
		const { size } = await stat(file);
		// Photos are compressed already
		zip.addReadStreamLazy(
			paths[i],
			{ size, compress: false, mtime: new Date(photo.readyAt!) },
			(use) => {
				reading = createReadStream(file);
				use(null, reading);
			}
		);
	}
	// The library's types forget that the size is given
	const size = await new Promise<number>((resolve) =>
		zip.end({ forceZip64Format: false, comment: '' }, resolve as () => void)
	);
	output.once('end', () => inbox.store.setDownloaded(link.id, now));
	// Cancelled halfway: the file being read is closed too
	output.once('close', () => reading?.destroy());
	return { body: Readable.toWeb(output) as ReadableStream<Uint8Array>, size };
}
