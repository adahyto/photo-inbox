import { defineParams } from '@sveltejs/kit/params';

export const params = defineParams({
	/** The id of a link in the owner's view */
	number: (param) => (/^[1-9]\d{0,14}$/.test(param) ? param : undefined)
});
