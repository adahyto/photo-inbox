import assert from 'node:assert/strict';
import { generateKeyPairSync } from 'node:crypto';
import { test } from 'node:test';
import { isOwner } from '../src/lib/server/access.ts';
import { readConfig } from '../src/lib/server/config.ts';
import { accessToken, certsUrl } from './helpers.ts';

const newKey = () =>
	generateKeyPairSync('rsa', { modulusLength: 2048 }).privateKey.export({ format: 'jwk' });
const key = newKey();
const configured = (certs = certsUrl(key)) =>
	readConfig({
		ACCESS_TEAM: 'example.cloudflareaccess.com',
		ACCESS_AUD: 'photos',
		ACCESS_EMAILS: 'Owner@example.com, second@example.com',
		ACCESS_CERTS_URL: certs
	}).access;

test('the owner comes in, on either address', async () => {
	assert.ok(await isOwner(configured(), accessToken(key)));
	assert.ok(await isOwner(configured(), accessToken(key, { email: 'SECOND@example.com' })));
});

test('nobody else does', async () => {
	const now = Math.floor(Date.now() / 1000);
	const good = accessToken(key);
	const [header, payload, signature] = good.split('.');
	const other = Buffer.from(JSON.stringify({ email: 'owner@example.com' })).toString('base64url');
	const none = Buffer.from(JSON.stringify({ alg: 'none', kid: 'k1' })).toString('base64url');
	const bad: Record<string, string | null> = {
		'no token': null,
		empty: '',
		rubbish: 'a.b.c',
		'another e-mail': accessToken(key, { email: 'guest@example.com' }),
		'no e-mail': accessToken(key, { email: undefined }),
		'another application': accessToken(key, { aud: ['other'] }),
		'another team': accessToken(key, { iss: 'https://evil.cloudflareaccess.com' }),
		expired: accessToken(key, { exp: now - 1 }),
		'without an end': accessToken(key, { exp: undefined }),
		'from the future': accessToken(key, { nbf: now + 600 }),
		'signed by someone else': accessToken(newKey()),
		'an unknown key': accessToken(key, {}, { kid: 'k2' }),
		'another algorithm': accessToken(key, {}, { alg: 'HS256' }),
		'no signature': `${none}.${payload}.`,
		'a changed payload': `${header}.${other}.${signature}`,
		'four parts': `${good}.x`
	};
	for (const [name, token] of Object.entries(bad)) {
		assert.equal(await isOwner(configured(), token), false, name);
	}
});

test('without settings the view is closed; half of them stop the start', async () => {
	assert.equal(readConfig({}).access, null);
	assert.equal(await isOwner(null, accessToken(key)), false);
	assert.throws(() => readConfig({ ACCESS_TEAM: 'example', ACCESS_AUD: 'photos' }), /go together/);
});

test('a new key of Cloudflare is found, and a silent Cloudflare does not lock the owner out', async (t) => {
	const next = newKey();
	let answer = certsUrl(key);
	let asked = 0;
	const real = globalThis.fetch;
	t.mock.method(globalThis, 'fetch', () => (asked++, real(answer)));
	t.mock.method(console, 'error', () => {});
	const access = configured('https://example.com/certs');
	const minute = 60_000;
	const now = Date.now();
	assert.ok(await isOwner(access, accessToken(key), now));
	answer = certsUrl(next, 'k2');
	const token = accessToken(next, {}, { kid: 'k2' });
	assert.equal(await isOwner(access, token, now + 1000), false);
	assert.equal(asked, 1, 'at most once a minute');
	assert.ok(await isOwner(access, token, now + minute));
	answer = 'data:text/plain,not-json';
	assert.ok(
		await isOwner(access, accessToken(next, { exp: now }, { kid: 'k2' }), now + 61 * minute)
	);
	assert.equal(asked, 3);
});
