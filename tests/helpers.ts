import { createHash, createPrivateKey, randomBytes, sign, type JsonWebKey } from 'node:crypto';
import { mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import sharp from 'sharp';
import { readConfig } from '../src/lib/server/config.ts';
import { Inbox } from '../src/lib/server/inbox.ts';
import type { Link } from '../src/lib/server/store.ts';

export const sha = (b: Buffer) => createHash('sha256').update(b).digest('hex');

/** As from a phone: where it was taken, the model, and how it was held. Noise, so that each one is different. */
export const phonePhoto = (width = 400, height = 300, orientation = 1) =>
	sharp(randomBytes(width * height * 3), { raw: { width, height, channels: 3 } })
		.jpeg({ quality: 90 })
		.withExif({
			IFD0: { Model: 'Zielony parapet 7' },
			IFD3: { GPSLatitudeRef: 'N', GPSLatitude: '51/1 19/1 0/1', GPSLongitude: '21/1 56/1 0/1' }
		})
		.withMetadata({ orientation })
		.toBuffer();

export async function newInbox(env: Record<string, string> = {}, dataDir?: string) {
	dataDir ??= await mkdtemp(join(tmpdir(), 'photo-inbox-'));
	return new Inbox(readConfig({ MIN_FREE_MB: '1', ...env, DATA_DIR: dataDir }));
}

export function newLink(inbox: Inbox, days = 14): Link {
	const now = Date.now();
	return inbox.store.createLink({
		place: 'Domki nad jeziorem',
		parts: [
			{ name: 'Jezioro i pomost', hint: '' },
			{ name: 'Łazienka', hint: 'Prysznic' }
		],
		expiresAt: now + days * 86400_000,
		deleteAt: now + (days + 30) * 86400_000
	});
}

const b64 = (s: string) => Buffer.from(s).toString('base64');
export const metadata = (part: number, sha256: string, name = 'IMG_1.jpg') =>
	`filename ${b64(name)},part ${b64(String(part))},sha256 ${b64(sha256)}`;

export const tusRequest = (method: string, headers: Record<string, string> = {}, body?: BodyInit) =>
	new Request('http://localhost/', {
		method,
		headers: { 'tus-resumable': '1.0.0', ...headers },
		body,
		duplex: 'half'
	} as RequestInit);

const part = (value: object) => Buffer.from(JSON.stringify(value)).toString('base64url');

/** A token as Cloudflare Access signs them, for owner@example.com until something else is said */
export function accessToken(key: JsonWebKey, claims: object = {}, header: object = {}) {
	const now = Math.floor(Date.now() / 1000);
	const payload = {
		aud: ['photos'],
		iss: 'https://example.cloudflareaccess.com',
		email: 'owner@example.com',
		iat: now,
		nbf: now,
		exp: now + 3600,
		...claims
	};
	const text = `${part({ alg: 'RS256', kid: 'k1', ...header })}.${part(payload)}`;
	const signature = sign('RSA-SHA256', Buffer.from(text), createPrivateKey({ key, format: 'jwk' }));
	return `${text}.${signature.toString('base64url')}`;
}

/** The public half, as published by Cloudflare */
export const certsUrl = ({ kty, n, e }: JsonWebKey, kid = 'k1') =>
	`data:application/json,${encodeURIComponent(JSON.stringify({ keys: [{ kty, n, e, kid }] }))}`;
