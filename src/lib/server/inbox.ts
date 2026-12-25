import { createHash, randomUUID } from 'node:crypto';
import {
	mkdir,
	open,
	readdir,
	readFile,
	rename,
	rm,
	stat,
	statfs,
	writeFile
} from 'node:fs/promises';
import { join } from 'node:path';
import { checkPhoto } from './check.ts';
import type { Config } from './config.ts';
import { endOfDay } from './dates.ts';
import { Refusal } from './refusal.ts';
import { Store, type Link, type Photo } from './store.ts';

const HOUR = 3600_000;

type Task = { stop: () => void; done: Promise<unknown> };
export type Announced = { partId: number; sha256: string; name: string; size: number };

/** Days between the end of a link and the end of its photos */
export const KEPT_DAYS = 30;

/** The name of a file in the ZIP: no paths, no control characters */
export const safeName = (name: string) =>
	name
		.normalize('NFC')
		// eslint-disable-next-line no-control-regex -- these are what is taken out
		.replace(/[\x00-\x1f\x7f/\\:*?"<>|]+/g, ' ')
		.trim()
		.slice(-120) || 'zdjecie';

/**
 * Receiving photos in pieces. How much of a photo has arrived is the length of its file, so a dropped connection or a
 * restart loses nothing that was written. When all of it is here, it is compared with the SHA-256 the sender
 * announced, checked and cleaned of metadata; only then does the sender hear that it has arrived.
 */
export class Inbox {
	store: Store;
	config: Config;
	#tasks = new Map<string, Task>();

	constructor(config: Config) {
		this.config = config;
		this.store = new Store(config.dataDir);
	}

	#dir = (linkId: number) => join(this.config.dataDir, 'photos', String(linkId));
	#file = (photo: Photo, end: string) => join(this.#dir(photo.linkId), `${photo.id}.${end}`);

	limits(link: Link) {
		return link.demo ? this.config.demo : this.config.limits;
	}

	/** A link that takes photos now */
	openLink(key: string, now = Date.now()): Link {
		const link = this.store.link(key);
		if (!link || link.deleteAt <= now) throw new Refusal(404, 'link-not-found');
		if (link.expiresAt <= now) throw new Refusal(410, 'link-expired');
		return link;
	}

	photo(link: Link, id: string): Photo {
		const photo = this.store.photo(link.id, id);
		if (!photo) throw new Refusal(404, 'photo-not-found');
		return photo;
	}

	async hasRoom(bytes = 0): Promise<boolean> {
		const disk = await statfs(this.config.dataDir);
		return disk.bavail * disk.bsize - bytes >= this.config.minFreeBytes;
	}

	/** The same photo announced again is the same upload: that is how sending goes on after the page was closed */
	async announce(link: Link, { partId, sha256, name, size }: Announced): Promise<Photo> {
		const limits = this.limits(link);
		if (!/^[0-9a-f]{64}$/.test(sha256) || !Number.isSafeInteger(size) || size < 1) {
			throw new Refusal(400, 'bad-request');
		}
		if (!this.store.parts(link.id).some((p) => p.id === partId))
			throw new Refusal(400, 'bad-request');
		if (size > limits.photoBytes) throw new Refusal(413, 'too-big');
		const room = await this.hasRoom(size);
		await mkdir(this.#dir(link.id), { recursive: true });
		// No waiting from here on, so that two at once cannot both take the last place
		const known = this.store.samePhoto(partId, sha256);
		if (known) {
			if (known.size !== size) throw new Refusal(400, 'bad-request');
			return known;
		}
		const inLink = this.store.used({ linkId: link.id });
		if (inLink.count >= limits.photos) throw new Refusal(413, 'too-many');
		if (inLink.bytes + size > limits.linkBytes) throw new Refusal(413, 'link-full');
		const all = this.store.used({ demo: !!link.demo });
		if (!room || all.bytes + size > limits.totalBytes) throw new Refusal(507, 'no-space');
		const id = randomUUID();
		this.store.addPhoto({ id, partId, sha256, name: safeName(name), size, createdAt: Date.now() });
		return this.photo(link, id);
	}

	async #written(photo: Photo): Promise<number> {
		return (await stat(this.#file(photo, 'part')).catch(() => null))?.size ?? 0;
	}

	/** Bytes received. A photo that came whole just before a restart is checked now. */
	async received(link: Link, id: string): Promise<number> {
		const photo = this.photo(link, id);
		if (photo.readyAt) return photo.size;
		const written = await this.#written(photo);
		if (written < photo.size) return written;
		await this.#alone(id, () => this.#finish(link.id, id));
		return photo.size;
	}

	/** The next bytes, from `offset`. Returns how many the server has, also when the connection broke halfway. */
	async append(
		link: Link,
		id: string,
		offset: number,
		body: ReadableStream<Uint8Array> | null,
		length: number | null
	): Promise<number> {
		this.photo(link, id);
		const reader = body?.getReader();
		// A phone that lost its connection comes back before the server notices: the newer request takes over
		return this.#alone(
			id,
			async (stopped) => {
				const photo = this.photo(link, id);
				let at = photo.readyAt ? photo.size : await this.#written(photo);
				if (offset !== at) throw new Refusal(409, 'wrong-offset');
				if (photo.readyAt) return at;
				if (length !== null && at + length > photo.size) throw new Refusal(413, 'too-big');
				const file = await open(this.#file(photo, 'part'), 'a');
				try {
					while (reader && !stopped()) {
						const piece = await reader.read().catch(() => null);
						if (!piece || piece.done) break;
						if (at + piece.value.length > photo.size) throw new Refusal(413, 'too-big');
						await file.writeFile(piece.value);
						at += piece.value.length;
					}
				} finally {
					await file.close();
				}
				if (at === photo.size) await this.#finish(link.id, id);
				return at;
			},
			() => void reader?.cancel().catch(() => {})
		);
	}

	/** One task at a time for a photo; a new one asks the previous to stop reading and waits for it */
	async #alone<T>(id: string, work: (stopped: () => boolean) => Promise<T>, onStop = () => {}) {
		for (let before = this.#tasks.get(id); before; before = this.#tasks.get(id)) {
			before.stop();
			await before.done;
		}
		let stopped = false;
		const stop = () => {
			if (stopped) return;
			stopped = true;
			onStop();
		};
		const result = work(() => stopped);
		const task = { stop, done: result.catch(() => {}) };
		this.#tasks.set(id, task);
		try {
			return await result;
		} finally {
			this.#tasks.delete(id);
		}
	}

	async #finish(linkId: number, id: string) {
		const photo = this.store.photo(linkId, id);
		if (!photo || photo.readyAt) return;
		const raw = await readFile(this.#file(photo, 'part'));
		let checked;
		try {
			if (createHash('sha256').update(raw).digest('hex') !== photo.sha256) {
				throw new Refusal(460, 'checksum');
			}
			checked = await checkPhoto(raw);
		} catch (e) {
			if (e instanceof Refusal) await this.#remove(photo);
			throw e;
		}
		await writeFile(this.#file(photo, 'thumb.webp'), checked.thumbnail);
		await writeFile(this.#file(photo, 'tmp'), checked.photo);
		await rename(this.#file(photo, 'tmp'), this.#file(photo, checked.format));
		const { format, width, height } = checked;
		if (!this.store.markReady(id, format, width, height, Date.now())) return this.#remove(photo);
		await rm(this.#file(photo, 'part'), { force: true });
	}

	async #remove(photo: Photo) {
		this.store.deletePhoto(photo.id);
		const files = await readdir(this.#dir(photo.linkId)).catch(() => []);
		for (const file of files.filter((f) => f.startsWith(photo.id))) {
			await rm(join(this.#dir(photo.linkId), file), { force: true });
		}
	}

	/** Where a photo that has arrived is, or its small copy */
	fileOf(photo: Photo, small = false): string {
		return this.#file(photo, small ? 'thumb.webp' : photo.format!);
	}

	newLink(place: string, parts: { name: string; hint: string }[], days: number, now = Date.now()) {
		const expiresAt = endOfDay(now, days);
		return this.store.createLink(
			{ place, parts, expiresAt, deleteAt: endOfDay(expiresAt, KEPT_DAYS) },
			now
		);
	}

	/** Also a link that has expired, for as long as it is here */
	extend(link: Link, days: number, now = Date.now()) {
		const expiresAt = endOfDay(Math.max(now, link.expiresAt), days);
		this.store.setDates(link.id, expiresAt, endOfDay(expiresAt, KEPT_DAYS));
	}

	async deleteLink(id: number) {
		this.store.deleteLink(id);
		await rm(this.#dir(id), { recursive: true, force: true });
	}

	async deletePhoto(link: Link, id: string) {
		await this.#alone(id, () => this.#remove(this.photo(link, id)));
	}

	/** At the sender's wish, also after the link has expired */
	async deletePhotos(link: Link) {
		for (const { id } of this.store.photosOf(link.id)) {
			await this.#alone(id, async () => {
				const photo = this.store.photo(link.id, id);
				if (photo) await this.#remove(photo);
			});
		}
	}

	/** Every minute, and at the start: what is past its date goes, with its files */
	async sweep(now = Date.now()) {
		for (const id of this.store.linksToDelete(now)) await this.deleteLink(id);
		for (const photo of this.store.unfinished()) {
			if (this.#tasks.has(photo.id)) continue;
			if (photo.createdAt + this.config.partialHours * HOUR <= now) await this.#remove(photo);
			else if ((await this.#written(photo)) >= photo.size) {
				await this.#alone(photo.id, () => this.#finish(photo.linkId, photo.id)).catch(() => {});
			}
		}
	}

	/** Directories without a link: the process stopped between the two deletions */
	async sweepOrphans() {
		const known = new Set(this.store.linkIds().map(String));
		const root = join(this.config.dataDir, 'photos');
		for (const dir of await readdir(root).catch(() => [])) {
			if (/^\d+$/.test(dir) && !known.has(dir)) await rm(join(root, dir), { recursive: true });
		}
	}
}
