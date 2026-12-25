import { fail, redirect } from '@sveltejs/kit';
import { readNewLink } from '#lib/new-link.ts';
import { inbox } from '#lib/server/index.ts';
import type { Actions } from './$types';

export const actions: Actions = {
	default: async ({ request }) => {
		const data = await request.formData();
		const typed = {
			place: String(data.get('place') ?? ''),
			parts: String(data.get('parts') ?? ''),
			days: String(data.get('days') ?? '')
		};
		const read = readNewLink(typed);
		if (!read.ok) return fail(400, { typed, place: read.place, parts: read.parts });
		const { place, parts, days } = read.link;
		redirect(303, `/panel/${inbox().newLink(place, parts, days).id}`);
	}
};
