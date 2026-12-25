/*
 * The server's side of tus 1.0 (https://tus.io/protocols/resumable-upload): the core protocol with the extensions
 * creation, expiration and termination. Any tus client can send here; tests/tus.test.ts does it with tus-js-client.
 */
import { Refusal } from './refusal.ts';
import type { Inbox } from './inbox.ts';
import type { Link } from './store.ts';

const VERSION = '1.0.0';

export function reply(
	status: number,
	headers: Record<string, string> = {},
	body: object | null = null
) {
	return new Response(body && JSON.stringify(body), {
		status,
		headers: {
			'tus-resumable': VERSION,
			'cache-control': 'no-store',
			...(body ? { 'content-type': 'application/json' } : {}),
			...headers
		}
	});
}

const whole = (value: string | null) => (value && /^\d{1,15}$/.test(value) ? Number(value) : null);

function metadata(header: string | null): Record<string, string> {
	const pairs = (header ?? '').split(',').map((pair) => pair.trim().split(/ +/));
	return Object.fromEntries(
		pairs.map(([key, value]) => [key, Buffer.from(value ?? '', 'base64').toString('utf8')])
	);
}

/** The answer of `work`, or the refusal in the protocol's form */
async function answer(request: Request, work: () => Promise<Response>): Promise<Response> {
	try {
		if (request.headers.get('tus-resumable') !== VERSION) {
			return reply(412, { 'tus-version': VERSION });
		}
		return await work();
	} catch (e) {
		if (e instanceof Refusal) return reply(e.status, {}, { error: e.code });
		console.error('upload', e);
		return reply(500, {}, { error: 'server' });
	}
}

const expires = (link: Link) => ({ 'upload-expires': new Date(link.expiresAt).toUTCString() });

export const options = (maxBytes: number) =>
	reply(204, {
		'tus-version': VERSION,
		'tus-extension': 'creation,expiration,termination',
		'tus-max-size': String(maxBytes)
	});

export const create = (inbox: Inbox, key: string, request: Request) =>
	answer(request, async () => {
		const link = inbox.openLink(key);
		const { part, sha256 = '', filename = '' } = metadata(request.headers.get('upload-metadata'));
		const photo = await inbox.announce(link, {
			partId: whole(part ?? null) ?? 0,
			sha256,
			name: filename,
			size: whole(request.headers.get('upload-length')) ?? 0
		});
		return reply(201, {
			location: `/p/${key}/upload/${photo.id}`,
			'upload-offset': String(await inbox.received(link, photo.id)),
			...expires(link)
		});
	});

export const head = (inbox: Inbox, key: string, id: string, request: Request) =>
	answer(request, async () => {
		const link = inbox.openLink(key);
		const { size } = inbox.photo(link, id);
		return reply(200, {
			'upload-offset': String(await inbox.received(link, id)),
			'upload-length': String(size),
			...expires(link)
		});
	});

export const patch = (inbox: Inbox, key: string, id: string, request: Request) =>
	answer(request, async () => {
		const link = inbox.openLink(key);
		if (request.headers.get('content-type') !== 'application/offset+octet-stream') {
			return reply(415);
		}
		const offset = whole(request.headers.get('upload-offset'));
		if (offset === null) throw new Refusal(400, 'bad-request');
		const length = whole(request.headers.get('content-length'));
		const received = await inbox.append(link, id, offset, request.body, length);
		return reply(204, { 'upload-offset': String(received), ...expires(link) });
	});

export const remove = (inbox: Inbox, key: string, id: string, request: Request) =>
	answer(request, async () => {
		await inbox.deletePhoto(inbox.openLink(key), id);
		return reply(204);
	});
