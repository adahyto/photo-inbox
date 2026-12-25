import { inbox } from '#lib/server/index.ts';
import { onDay, stateOf } from '#lib/server/panel.ts';
import type { LayoutServerLoad } from './$types';

export const load: LayoutServerLoad = () => ({
	links: inbox()
		.store.clientLinks()
		.map((link) => ({
			id: link.id,
			place: link.place,
			state: stateOf(link),
			until: link.expiresAt > Date.now() ? `do ${onDay(link.expiresAt)}` : 'link wygasł'
		}))
});
