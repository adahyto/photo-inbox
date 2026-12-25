import { redirect } from '@sveltejs/kit';
import { inbox } from '#lib/server/index.ts';
import { atTime, linkOr404, onDay } from '#lib/server/panel.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = ({ params, url }) => {
	const link = linkOr404(params.id);
	const { store } = inbox();
	const { bytes, lastReadyAt, unfinished } = store.clientLinks().find((l) => l.id === link.id)!;
	const all = store.photosOf(link.id).filter((p) => p.readyAt);
	return {
		id: link.id,
		place: link.place,
		address: `${url.origin}/p/${link.key}`,
		open: link.expiresAt > Date.now(),
		expires: onDay(link.expiresAt),
		deleted: onDay(link.deleteAt),
		ready: all.length,
		unfinished,
		mb: Math.max(1, Math.round(bytes / 1024 / 1024)),
		last: lastReadyAt && atTime(lastReadyAt),
		parts: store.parts(link.id).map(({ id, name }) => ({
			id,
			name,
			photos: all.filter((p) => p.partId === id).map((p) => ({ id: p.id, name: p.name }))
		}))
	};
};

export const actions: Actions = {
	extend: ({ params }) => {
		inbox().extend(linkOr404(params.id), 14);
		redirect(303, `/panel/${params.id}`);
	},
	remove: async ({ params }) => {
		await inbox().deleteLink(linkOr404(params.id).id);
		redirect(303, '/panel');
	}
};
