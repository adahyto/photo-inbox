import { inbox } from '$lib/server';
import { create, options } from '$lib/server/tus';

export const OPTIONS = () => options(inbox().config.limits.photoBytes);
export const POST = ({ params, request }) => create(inbox(), params.key, request);
