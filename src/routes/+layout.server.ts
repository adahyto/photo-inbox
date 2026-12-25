import type { LayoutServerLoad } from './$types';
import { inbox } from '$lib/server';

export const load: LayoutServerLoad = () => {
	const { brand, contact } = inbox().config;
	return { brand, contact };
};
