import { env } from '$env/dynamic/private';
import { readConfig } from './config.ts';
import { Inbox } from './inbox.ts';

let opened: Inbox | undefined;

/** The one inbox of the running app */
export const inbox = () => (opened ??= new Inbox(readConfig(env)));

export function startSweeping() {
	const sweep = () =>
		inbox()
			.sweep()
			.catch((e) => console.error('sweep', e));
	void inbox()
		.sweepOrphans()
		.catch((e) => console.error('orphans', e))
		.then(sweep);
	setInterval(sweep, 60_000).unref();
}
