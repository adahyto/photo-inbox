import { fail, redirect } from '@sveltejs/kit';
import { inbox } from '#lib/server/index.ts';
import { newDemo } from '#lib/server/demo.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = () => {
	const { photos, photoBytes, minutes } = inbox().config.demo;
	return { photos, photoMb: Math.floor(photoBytes / 1024 / 1024), minutes };
};

export const actions: Actions = {
	default: ({ getClientAddress }) => {
		const link = newDemo(inbox(), getClientAddress());
		if (!link) return fail(429, { busy: true });
		redirect(303, `/p/${link.key}`);
	}
};
