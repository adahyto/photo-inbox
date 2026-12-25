import { inbox } from '$lib/server';
import { onDay, stateOf } from '$lib/server/panel';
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
