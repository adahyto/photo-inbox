import { inbox } from '#lib/server/index.ts';
import { head, options, patch, remove, reply } from '#lib/server/tus.ts';

export const OPTIONS = () => options(inbox().config.limits.photoBytes);
export const HEAD = ({ params, request }) => head(inbox(), params.key, params.id, request);
export const PATCH = ({ params, request }) => patch(inbox(), params.key, params.id, request);
export const DELETE = ({ params, request }) => remove(inbox(), params.key, params.id, request);

/** For clients that cannot send PATCH or DELETE */
export const POST = (event) => {
	const method = event.request.headers.get('x-http-method-override');
	if (method === 'PATCH') return PATCH(event);
	return method === 'DELETE' ? DELETE(event) : reply(405, { allow: 'HEAD, PATCH, DELETE' });
};
