import { error } from '@sveltejs/kit';
import { inbox } from '#lib/server/index.ts';
import type { PageServerLoad } from './$types';

// Said by the server, so that the page reads the same before and after it starts, in any time zone
const zone = { timeZone: 'Europe/Warsaw' };
const day = new Intl.DateTimeFormat('pl', {
	...zone,
	day: 'numeric',
	month: 'long',
	year: 'numeric'
});
const hour = new Intl.DateTimeFormat('pl', { ...zone, hour: '2-digit', minute: '2-digit' });

export const load: PageServerLoad = ({ params }) => {
	const now = Date.now();
	const { store } = inbox();
	const link = store.link(params.key);
	if (!link || link.deleteAt <= now) error(404);
	const { photos, photoBytes, linkBytes } = inbox().limits(link);
	const demo = !!link.demo;
	const when = (time: number) => (demo ? hour : day).format(time);
	const all = store.photosOf(link.id);
	return {
		place: link.place,
		demo,
		open: link.expiresAt > now,
		expires: when(link.expiresAt),
		deleted: when(link.deleteAt),
		parts: store.parts(link.id),
		ready: all.filter((p) => p.readyAt).length,
		/** Begun on this link and not finished, as when the page was closed */
		unfinished: all.filter((p) => !p.readyAt).map(({ partId, name }) => ({ partId, name })),
		limits: {
			photos,
			photoMb: Math.floor(photoBytes / 1024 / 1024),
			linkMb: Math.floor(linkBytes / 1024 / 1024),
			demo
		}
	};
};
