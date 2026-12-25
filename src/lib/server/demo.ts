import type { Inbox } from './inbox.ts';
import type { Link } from './store.ts';

const HOUR = 3600_000;
const PARTS = [
	{ name: 'Dom i otoczenie', hint: 'Dom z zewnątrz, ogród, miejsce na ognisko' },
	{ name: 'Pokój dwuosobowy', hint: 'Cały pokój od drzwi, łóżko, okno' },
	{ name: 'Łazienka', hint: 'Prysznic, umywalka' }
];

/** Addresses that made a demo within the last hour. In memory only: never written down, gone with a restart. */
const made = new Map<string, number[]>();

/** A link for one visitor. Nobody can see its photos, and they go with it after a quarter of an hour. */
export function newDemo(inbox: Inbox, address: string, now = Date.now()): Link | null {
	for (const [a, times] of made) {
		const recent = times.filter((t) => t > now - HOUR);
		if (recent.length) made.set(a, recent);
		else made.delete(a);
	}
	const times = made.get(address) ?? [];
	if (times.length >= inbox.config.demo.perHour) return null;
	made.set(address, [...times, now]);
	const end = now + inbox.config.demo.minutes * 60_000;
	return inbox.store.createLink(
		{ place: 'Pensjonat Pod Lipami', parts: PARTS, expiresAt: end, deleteAt: end, demo: true },
		now
	);
}
