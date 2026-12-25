import { inbox } from '#lib/server/index.ts';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = () => {
	const { operator, demo, partialHours } = inbox().config;
	return { operator, partialHours, demoMinutes: demo.minutes };
};
