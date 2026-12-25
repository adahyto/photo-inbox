import { error } from '@sveltejs/kit';
import { readFile } from 'node:fs/promises';
import { inbox } from '#lib/server/index.ts';
import { linkOr404 } from '#lib/server/panel.ts';

/** A photo, or its small copy with ?maly */
export const GET = async ({ params, url }) => {
	const link = linkOr404(params.id);
	const photo = inbox().store.photo(link.id, params.photo);
	if (!photo?.readyAt) error(404);
	const small = url.searchParams.has('maly');
	const file = await readFile(inbox().fileOf(photo, small)).catch(() => error(404));
	return new Response(new Uint8Array(file), {
		headers: { 'content-type': small ? 'image/webp' : `image/${photo.format}` }
	});
};
