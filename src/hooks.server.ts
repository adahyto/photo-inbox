import type { Handle, ServerInit } from '@sveltejs/kit/hooks';
import { dev } from '$app/env';
import { inbox, startSweeping } from '#lib/server/index.ts';
import { isOwner } from '#lib/server/access.ts';

export const init: ServerInit = () => startSweeping();

export const handle: Handle = async ({ event, resolve }) => {
	const panel = event.route.id?.startsWith('/panel');
	// The one door to everything under /panel: pages, their data, actions, photos and the ZIP
	const allowed =
		!panel ||
		dev ||
		(await isOwner(inbox().config.access, event.request.headers.get('cf-access-jwt-assertion')));
	const response = allowed
		? await resolve(event)
		: new Response('Ta strona jest tylko dla właściciela.', {
				status: 403,
				headers: { 'content-type': 'text/plain; charset=utf-8' }
			});
	if (panel || event.url.pathname.startsWith('/p/')) {
		// The address of a link is its key: not for search engines, caches or other sites
		response.headers.set('x-robots-tag', 'noindex');
		response.headers.set('cache-control', 'no-store');
	}
	response.headers.set('x-content-type-options', 'nosniff');
	response.headers.set('referrer-policy', 'same-origin');
	return response;
};
