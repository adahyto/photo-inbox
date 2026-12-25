import { randomInt } from 'node:crypto';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';

const SCHEMA = `
CREATE TABLE links (
	id INTEGER PRIMARY KEY AUTOINCREMENT,
	key TEXT NOT NULL UNIQUE,
	place TEXT NOT NULL,
	demo INTEGER NOT NULL,
	createdAt INTEGER NOT NULL,
	expiresAt INTEGER NOT NULL,
	deleteAt INTEGER NOT NULL,
	downloadedAt INTEGER
) STRICT;
CREATE TABLE parts (
	id INTEGER PRIMARY KEY AUTOINCREMENT,
	linkId INTEGER NOT NULL REFERENCES links ON DELETE CASCADE,
	position INTEGER NOT NULL,
	name TEXT NOT NULL,
	hint TEXT NOT NULL
) STRICT;
CREATE INDEX partsOfLink ON parts (linkId);
CREATE TABLE photos (
	id TEXT PRIMARY KEY,
	partId INTEGER NOT NULL REFERENCES parts ON DELETE CASCADE,
	sha256 TEXT NOT NULL,
	name TEXT NOT NULL,
	size INTEGER NOT NULL,
	createdAt INTEGER NOT NULL,
	readyAt INTEGER,
	format TEXT,
	width INTEGER,
	height INTEGER,
	UNIQUE (partId, sha256)
) STRICT;
`;

export type Link = {
	id: number;
	key: string;
	place: string;
	demo: 0 | 1;
	createdAt: number;
	expiresAt: number;
	deleteAt: number;
	/** Photos that were ready by then are in a ZIP that the owner has */
	downloadedAt: number | null;
};
/** A link in the owner's list */
export type LinkSummary = Link & {
	ready: number;
	unfinished: number;
	bytes: number;
	lastReadyAt: number | null;
};
export type Part = { id: number; name: string; hint: string; ready: number };
export type Photo = {
	id: string;
	linkId: number;
	partId: number;
	sha256: string;
	/** The name on the sender's phone */
	name: string;
	/** Bytes the sender announced; counted against the limits from the first moment */
	size: number;
	createdAt: number;
	/** Received whole and checked; null while it is on its way */
	readyAt: number | null;
	format: string | null;
};
export type NewLink = {
	place: string;
	parts: { name: string; hint: string }[];
	expiresAt: number;
	deleteAt: number;
	demo?: boolean;
};

const PHOTO = `SELECT photos.*, parts.linkId FROM photos JOIN parts ON parts.id = photos.partId`;

/** 12 characters without the ones that look alike (0 o, 1 l i): 59 bits, k7m2-xq9d-4hvt */
export function newKey(): string {
	const alphabet = '23456789abcdefghjkmnpqrstuvwxyz';
	const chars = Array.from({ length: 12 }, () => alphabet[randomInt(alphabet.length)]).join('');
	return chars.match(/.{4}/g)!.join('-');
}

/** What is known of links and photos; the photos themselves are files (inbox.ts) */
export class Store {
	db: DatabaseSync;

	constructor(dataDir: string) {
		mkdirSync(dataDir, { recursive: true });
		this.db = new DatabaseSync(join(dataDir, 'inbox.db'));
		this.db.exec(
			'PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 3000;'
		);
		const { user_version } = this.db.prepare('PRAGMA user_version').get() as {
			user_version: number;
		};
		if (user_version === 0) this.db.exec(`BEGIN; ${SCHEMA} PRAGMA user_version = 1; COMMIT;`);
	}

	createLink({ place, parts, expiresAt, deleteAt, demo = false }: NewLink, now = Date.now()): Link {
		const key = newKey();
		this.db.exec('BEGIN');
		try {
			const { lastInsertRowid } = this.db
				.prepare(
					'INSERT INTO links (key, place, demo, createdAt, expiresAt, deleteAt) VALUES (?, ?, ?, ?, ?, ?)'
				)
				.run(key, place, Number(demo), now, expiresAt, deleteAt);
			const part = this.db.prepare(
				'INSERT INTO parts (linkId, position, name, hint) VALUES (?, ?, ?, ?)'
			);
			parts.forEach(({ name, hint }, i) => part.run(lastInsertRowid, i, name, hint));
			this.db.exec('COMMIT');
		} catch (e) {
			this.db.exec('ROLLBACK');
			throw e;
		}
		return this.link(key)!;
	}

	link(key: string): Link | undefined {
		return this.db.prepare('SELECT * FROM links WHERE key = ?').get(key) as Link | undefined;
	}

	/** The clients' links, the newest first. The demo's are nobody's to look at. */
	clientLinks(): LinkSummary[] {
		return this.db
			.prepare(
				`SELECT links.*, COUNT(readyAt) AS ready, COUNT(photos.id) - COUNT(readyAt) AS unfinished,
				COALESCE(SUM(size) FILTER (WHERE readyAt IS NOT NULL), 0) AS bytes, MAX(readyAt) AS lastReadyAt
				FROM links LEFT JOIN parts ON linkId = links.id LEFT JOIN photos ON partId = parts.id
				WHERE demo = 0 GROUP BY links.id ORDER BY links.id DESC`
			)
			.all() as LinkSummary[];
	}

	clientLink(id: number): Link | undefined {
		return this.db.prepare('SELECT * FROM links WHERE id = ? AND demo = 0').get(id) as
			Link | undefined;
	}

	setDates(id: number, expiresAt: number, deleteAt: number) {
		this.db
			.prepare('UPDATE links SET expiresAt = ?, deleteAt = ? WHERE id = ?')
			.run(expiresAt, deleteAt, id);
	}

	setDownloaded(id: number, at: number) {
		this.db.prepare('UPDATE links SET downloadedAt = ? WHERE id = ?').run(at, id);
	}

	linkIds(): number[] {
		return (this.db.prepare('SELECT id FROM links').all() as { id: number }[]).map((l) => l.id);
	}

	linksToDelete(now: number): number[] {
		const rows = this.db.prepare('SELECT id FROM links WHERE deleteAt <= ?').all(now);
		return (rows as { id: number }[]).map((l) => l.id);
	}

	deleteLink(id: number) {
		this.db.prepare('DELETE FROM links WHERE id = ?').run(id);
	}

	parts(linkId: number): Part[] {
		return this.db
			.prepare(
				`SELECT parts.id, parts.name, hint, COUNT(readyAt) AS ready FROM parts
				LEFT JOIN photos ON partId = parts.id WHERE linkId = ? GROUP BY parts.id ORDER BY position`
			)
			.all(linkId) as Part[];
	}

	photo(linkId: number, id: string): Photo | undefined {
		return this.db.prepare(`${PHOTO} WHERE photos.id = ? AND linkId = ?`).get(id, linkId) as
			Photo | undefined;
	}

	samePhoto(partId: number, sha256: string): Photo | undefined {
		return this.db.prepare(`${PHOTO} WHERE partId = ? AND sha256 = ?`).get(partId, sha256) as
			Photo | undefined;
	}

	photosOf(linkId: number): Photo[] {
		return this.db
			.prepare(`${PHOTO} WHERE linkId = ? ORDER BY position, photos.createdAt, photos.id`)
			.all(linkId) as Photo[];
	}

	unfinished(): Photo[] {
		return this.db.prepare(`${PHOTO} WHERE readyAt IS NULL`).all() as Photo[];
	}

	/** Photos and their bytes in a link, or in all links of its kind (the demo, or the clients') */
	used(where: { linkId: number } | { demo: boolean }): { count: number; bytes: number } {
		const [column, value] =
			'linkId' in where ? ['links.id', where.linkId] : ['links.demo', Number(where.demo)];
		return this.db
			.prepare(
				`SELECT COUNT(*) AS count, COALESCE(SUM(size), 0) AS bytes FROM photos
				JOIN parts ON parts.id = partId JOIN links ON links.id = linkId WHERE ${column} = ?`
			)
			.get(value) as { count: number; bytes: number };
	}

	addPhoto(photo: Pick<Photo, 'id' | 'partId' | 'sha256' | 'name' | 'size' | 'createdAt'>) {
		this.db
			.prepare(
				'INSERT INTO photos (id, partId, sha256, name, size, createdAt) VALUES (?, ?, ?, ?, ?, ?)'
			)
			.run(photo.id, photo.partId, photo.sha256, photo.name, photo.size, photo.createdAt);
	}

	/** False when the photo was deleted in the meantime */
	markReady(id: string, format: string, width: number, height: number, now: number): boolean {
		const { changes } = this.db
			.prepare('UPDATE photos SET readyAt = ?, format = ?, width = ?, height = ? WHERE id = ?')
			.run(now, format, width, height, id);
		return changes === 1;
	}

	deletePhoto(id: string) {
		this.db.prepare('DELETE FROM photos WHERE id = ?').run(id);
	}
}
