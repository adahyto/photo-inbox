import { LINK_CODES, PHOTO_CODES, type LinkCode, type PhotoCode } from './problems.ts';

/** The server said no, and would say it again */
export class Refused extends Error {
	code: PhotoCode | LinkCode;
	constructor(code: PhotoCode | LinkCode) {
		super(code);
		this.code = code;
	}
}

/** Worth another try. `network`: nobody answered, so it does not count against the photo. */
export class TryAgain extends Error {
	network: boolean;
	constructor(message: string, network: boolean) {
		super(message);
		this.network = network;
	}
}

const KB = 1024;
const SMALLEST = 256 * KB;
const LARGEST = 5 * KB * KB;
const PIECE_SECONDS = 4;
const PIECE_TIMEOUT = 90_000;

/**
 * How much to send at a time. Proxies on the way hand over a request only when it is whole, so what is lost with a
 * connection is the last piece: about four seconds of sending, on any connection.
 */
export class Pace {
	piece = 1024 * KB;

	sent(bytes: number, ms: number) {
		const wanted = (bytes / Math.max(ms, 1)) * PIECE_SECONDS * 1000;
		this.piece = Math.round(
			Math.min(LARGEST, Math.max(SMALLEST, Math.min(wanted, this.piece * 2)))
		);
	}
	failed() {
		this.piece = Math.max(SMALLEST, Math.round(this.piece / 2));
	}
}

const base64 = (text: string) =>
	btoa(Array.from(new TextEncoder().encode(text), (b) => String.fromCharCode(b)).join(''));

async function request(url: string, init: RequestInit): Promise<Response> {
	let response: Response;
	try {
		response = await fetch(url, {
			...init,
			headers: { ...init.headers, 'tus-resumable': '1.0.0' },
			signal: AbortSignal.timeout(PIECE_TIMEOUT)
		});
	} catch (e) {
		throw new TryAgain(String(e), true);
	}
	if (response.ok) return response;
	const body = await response.json().catch(() => null);
	const code = body?.error;
	if ([...PHOTO_CODES, ...LINK_CODES].includes(code)) throw new Refused(code);
	// 502–504 and Cloudflare's 52x: the app is not there, as when it is being updated
	const { status } = response;
	throw new TryAgain(`${status} ${code ?? ''}`, status === 429 || (status > 501 && status !== 507));
}

const offsetOf = (response: Response) => Number(response.headers.get('upload-offset'));

export type Outgoing = { file: Blob; name: string; part: number; sha256: string };

/**
 * Sends one photo with the tus 1.0 protocol. Calling it again after a TryAgain goes on where the server has stopped
 * receiving: the photo is known by its part and SHA-256.
 */
export async function sendPhoto(
	base: string,
	{ file, name, part, sha256 }: Outgoing,
	pace: Pace,
	progress: (bytes: number) => void
) {
	const created = await request(base, {
		method: 'POST',
		headers: {
			'upload-length': String(file.size),
			'upload-metadata': `filename ${base64(name)},part ${base64(String(part))},sha256 ${base64(sha256)}`
		}
	});
	const url = created.headers.get('location')!;
	let offset = offsetOf(created);
	progress(offset);
	while (offset < file.size) {
		const piece = file.slice(offset, offset + pace.piece);
		const started = performance.now();
		try {
			const answer = await request(url, {
				method: 'PATCH',
				headers: {
					'content-type': 'application/offset+octet-stream',
					'upload-offset': String(offset)
				},
				body: piece
			});
			offset = offsetOf(answer);
		} catch (e) {
			if (e instanceof TryAgain) pace.failed();
			throw e;
		}
		pace.sent(piece.size, performance.now() - started);
		progress(offset);
	}
}

export async function sha256(file: Blob): Promise<string> {
	const digest = await crypto.subtle.digest('SHA-256', await file.arrayBuffer());
	return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
}
