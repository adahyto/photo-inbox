import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { Readable } from 'node:stream';
import { test } from 'node:test';
import { Upload } from 'tus-js-client';
import { create, head, patch, remove } from '../src/lib/server/tus.ts';
import { newInbox, newLink, phonePhoto, sha } from './helpers.ts';

test("the protocol's own client sends a photo, stops and resumes", async () => {
	const inbox = await newInbox();
	const { key, id: linkId } = newLink(inbox);
	const server = createServer(async (req, res) => {
		const request = new Request(`http://localhost${req.url}`, {
			method: req.method,
			headers: req.headers as Record<string, string>,
			body: ['GET', 'HEAD'].includes(req.method!) ? undefined : Readable.toWeb(req),
			duplex: 'half'
		} as RequestInit);
		const id = req.url!.split('/upload/')[1];
		const work = { HEAD: head, PATCH: patch, DELETE: remove }[req.method!];
		const answer = await (work ? work(inbox, key, id, request) : create(inbox, key, request));
		res.writeHead(answer.status, Object.fromEntries(answer.headers));
		res.end(Buffer.from(await answer.arrayBuffer()));
	});
	await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
	try {
		const photo = await phonePhoto(900, 700);
		const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
		const options = {
			endpoint: `${base}/p/${key}/upload`,
			chunkSize: 100_000,
			retryDelays: null,
			metadata: {
				filename: 'IMG_1.jpg',
				part: String(inbox.store.parts(linkId)[0].id),
				sha256: sha(photo)
			}
		};
		let url = '';
		await new Promise<void>((resolve, reject) => {
			const upload = new Upload(photo, {
				...options,
				onError: reject,
				onChunkComplete: () => {
					url = upload.url!;
					void upload.abort().then(resolve);
				}
			});
			upload.start();
		});
		assert.equal(inbox.store.parts(linkId)[0].ready, 0);
		await new Promise<void>((resolve, reject) => {
			new Upload(photo, {
				...options,
				uploadUrl: url,
				onError: reject,
				onSuccess: () => resolve()
			}).start();
		});
		assert.equal(inbox.store.parts(linkId)[0].ready, 1);
		await Upload.terminate(url, { retryDelays: null });
		assert.equal(inbox.store.photosOf(linkId).length, 0);
	} finally {
		server.closeAllConnections();
		server.close();
	}
});
