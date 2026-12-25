import { error } from '@sveltejs/kit';
import { inbox } from '#lib/server/index.ts';

/** "Delete all my photos": works for as long as they are here, also after the link has expired */
export const DELETE = async ({ params }) => {
	const link = inbox().store.link(params.key);
	if (!link) error(404, 'link-not-found');
	await inbox().deletePhotos(link);
	return new Response(null, { status: 204 });
};
