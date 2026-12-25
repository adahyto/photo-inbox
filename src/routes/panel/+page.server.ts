import { redirect } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';

/** The newest link, if there is one */
export const load: PageServerLoad = async ({ parent }) => {
	const { links } = await parent();
	if (links.length) redirect(303, `/panel/${links[0].id}`);
};
