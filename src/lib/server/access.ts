/*
 * The owner's view is behind Cloudflare Access: it asks for a code sent by e-mail and adds a signed token to every
 * request it lets through. The token is checked here as well, so a mistake in the settings there, or a way around
 * Cloudflare, opens nothing.
 */
import { createPublicKey, verify, type JsonWebKey } from 'node:crypto';
import type { Access } from './config.ts';

type Keys = { byId: Map<string, JsonWebKey>; readAt: number };
const known = new Map<string, Keys>();

/** The keys change every few weeks: an unknown one is looked up, but at most once a minute */
async function keyOf(url: string, id: string, now: number): Promise<JsonWebKey | undefined> {
	const before = known.get(url);
	const fresh = before && now - before.readAt < (before.byId.has(id) ? 3600_000 : 60_000);
	if (fresh) return before.byId.get(id);
	try {
		const response = await fetch(url, { signal: AbortSignal.timeout(5000) });
		const { keys } = (await response.json()) as { keys: (JsonWebKey & { kid: string })[] };
		known.set(url, { byId: new Map(keys.map((k) => [k.kid, k])), readAt: now });
	} catch (e) {
		// Cloudflare does not answer: what is known stays good
		console.error('access keys', e);
		if (before) before.readAt = now;
	}
	return known.get(url)?.byId.get(id);
}

const decoded = (part: string) => JSON.parse(Buffer.from(part, 'base64url').toString('utf8'));

export async function isOwner(access: Access | null, token: string | null, now = Date.now()) {
	if (!access || !token) return false;
	try {
		const [header, payload, signature, ...more] = token.split('.');
		if (!signature || more.length) return false;
		const { alg, kid } = decoded(header);
		if (alg !== 'RS256') return false;
		const jwk = await keyOf(access.certsUrl, String(kid), now);
		if (!jwk) return false;
		const signed = verify(
			'RSA-SHA256',
			Buffer.from(`${header}.${payload}`),
			createPublicKey({ key: jwk, format: 'jwk' }),
			Buffer.from(signature, 'base64url')
		);
		if (!signed) return false;
		const { aud, iss, exp, nbf, email } = decoded(payload);
		const seconds = now / 1000;
		return (
			[aud].flat().includes(access.audience) &&
			iss === `https://${access.team}.cloudflareaccess.com` &&
			exp > seconds &&
			!(nbf > seconds + 60) &&
			access.emails.includes(String(email).toLowerCase())
		);
	} catch {
		return false;
	}
}
