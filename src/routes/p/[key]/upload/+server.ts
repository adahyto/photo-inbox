import { inbox } from '#lib/server/index.ts';
import { create, options } from '#lib/server/tus.ts';

export const OPTIONS = () => options(inbox().config.limits.photoBytes);
export const POST = ({ params, request }) => create(inbox(), params.key, request);
