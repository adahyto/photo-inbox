import { error } from '@sveltejs/kit';
import { inbox } from './index.ts';
import type { Link, LinkSummary } from './store.ts';
import { photos } from '../words.ts';

const zone = { timeZone: 'Europe/Warsaw' };
const day = new Intl.DateTimeFormat('pl', { ...zone, day: 'numeric', month: 'long' });
const hour = new Intl.DateTimeFormat('pl', { ...zone, hour: '2-digit', minute: '2-digit' });

export const onDay = (time: number) => day.format(time);
export const atTime = (time: number, now = Date.now()) =>
	`${onDay(time) === onDay(now) && now - time < 86400_000 ? 'dziś' : onDay(time)} o ${hour.format(time)}`;

/** A link of a client; the demo's are not found */
export function linkOr404(id: string): Link {
	const link = inbox().store.clientLink(Number(id));
	if (!link || link.deleteAt <= Date.now()) error(404);
	return link;
}

export function stateOf(link: LinkSummary): string {
	if (link.unfinished) return `${photos(link.ready)}, w trakcie`;
	if (!link.ready) return 'czeka na zdjęcia';
	const downloaded = link.downloadedAt !== null && link.downloadedAt >= link.lastReadyAt!;
	return `${photos(link.ready)}, ${downloaded ? 'pobrane' : 'do pobrania'}`;
}
