import type { Handle, ServerInit } from '@sveltejs/kit';
import { startSweeping } from '$lib/server';

export const init: ServerInit = () => startSweeping();

export const handle: Handle = async ({ event, resolve }) => {
	const response = await resolve(event);
	if (event.url.pathname.startsWith('/p/')) {
		// The address is the key: not for search engines, caches or other sites
		response.headers.set('x-robots-tag', 'noindex');
		response.headers.set('cache-control', 'no-store');
	}
	response.headers.set('x-content-type-options', 'nosniff');
	response.headers.set('referrer-policy', 'same-origin');
	return response;
};
