import { error } from '@sveltejs/kit';
import { inbox } from '#lib/server/index.ts';
import { safeName } from '#lib/server/inbox.ts';
import { linkOr404 } from '#lib/server/panel.ts';
import { zipOf } from '#lib/server/zip.ts';

export const GET = async ({ params }) => {
	const link = linkOr404(params.id);
	if (
		!inbox()
			.store.parts(link.id)
			.some((p) => p.ready)
	)
		error(404);
	const { body, size } = await zipOf(inbox(), link);
	const name = encodeURIComponent(`${safeName(link.place)}.zip`).replace(/['()*]/g, escape);
	return new Response(body, {
		headers: {
			'content-type': 'application/zip',
			'content-length': String(size),
			'content-disposition': `attachment; filename="zdjecia.zip"; filename*=UTF-8''${name}`
		}
	});
};
