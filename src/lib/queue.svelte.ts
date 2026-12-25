import { sniff } from './sniff';
import { LINK_CODES, type Problem } from './problems';
import { Pace, Refused, sendPhoto, sha256, TryAgain } from './tus-client';

export type Item = {
	id: number;
	part: number;
	file: File;
	/** Bytes the server has */
	sent: number;
	state: 'waiting' | 'sending' | 'sent' | 'refused';
	problem?: Problem;
	sha256?: string;
};

const TRIES = 5;

/** Photos chosen on this page, sent one after another for as long as it takes */
export class Queue {
	items = $state<Item[]>([]);
	/** Nobody answers; sending goes on by itself when they do */
	waiting = $state(false);
	active = $state(false);
	#base: string;
	#maxBytes: number;
	#pace = new Pace();
	#next = 1;
	#wake = () => {};
	#ended: () => void;

	constructor(base: string, maxBytes: number, ended: () => void) {
		this.#base = base;
		this.#maxBytes = maxBytes;
		this.#ended = ended;
	}

	of = (part: number) => this.items.filter((i) => i.part === part && i.state !== 'refused');
	refused = (part: number) => this.items.filter((i) => i.part === part && i.state === 'refused');
	accepted = $derived(this.items.filter((i) => i.state !== 'refused'));
	sent = $derived(this.accepted.filter((i) => i.state === 'sent').length);
	percent = $derived.by(() => {
		const all = this.accepted.reduce((sum, i) => sum + i.file.size, 0);
		return all ? Math.floor((this.accepted.reduce((sum, i) => sum + i.sent, 0) / all) * 100) : 0;
	});

	add(part: number, files: Iterable<File>) {
		if (!this.active) this.items = [];
		// What was refused here before has been read; now it is about the new ones
		this.items = this.items.filter((i) => i.part !== part || i.state !== 'refused');
		for (const file of files) {
			this.items.push({ id: this.#next++, part, file, sent: 0, state: 'waiting' });
		}
		if (!this.active) void this.#run();
	}

	/** The connection is back, or the phone was unlocked: no need to wait for the next try */
	hurry = () => this.#wake();

	async #run() {
		this.active = true;
		for (;;) {
			const item = this.items.find((i) => i.state === 'waiting');
			if (!item) break;
			item.state = 'sending';
			try {
				await this.#send(item);
			} catch (e) {
				// The link itself is gone or has expired: the page will say so
				if (!(e instanceof Refused)) throw e;
				break;
			}
		}
		this.active = false;
		this.waiting = false;
		this.#ended();
	}

	#refuse(item: Item, problem: Problem) {
		item.state = 'refused';
		item.problem = problem;
	}

	async #send(item: Item) {
		if (item.file.size > this.#maxBytes) return this.#refuse(item, 'too-big');
		try {
			const kind = sniff(new Uint8Array(await item.file.slice(0, 16).arrayBuffer()));
			if (!kind || kind === 'heic') return this.#refuse(item, kind ?? 'not-a-photo');
			item.sha256 = await sha256(item.file);
		} catch {
			return this.#refuse(item, 'unreadable');
		}
		// Chosen twice: one of them is enough
		const same = (i: Item) => i !== item && i.part === item.part && i.sha256 === item.sha256;
		if (this.accepted.some(same)) {
			this.items = this.items.filter((i) => i.id !== item.id);
			return;
		}
		let failures = 0;
		for (let pause = 1000; ; pause = Math.min(pause * 2, 30_000)) {
			const before = item.sent;
			try {
				await sendPhoto(
					this.#base,
					{ file: item.file, name: item.file.name, part: item.part, sha256: item.sha256 },
					this.#pace,
					(bytes) => {
						item.sent = bytes;
						this.waiting = false;
					}
				);
				item.state = 'sent';
				return;
			} catch (e) {
				if (e instanceof Refused) {
					if ((LINK_CODES as readonly string[]).includes(e.code)) throw e;
					return this.#refuse(item, e.code as Problem);
				}
				if (!(e instanceof TryAgain)) return this.#refuse(item, 'unreadable');
				if (!e.network && ++failures >= TRIES) return this.#refuse(item, 'server');
				if (e.network) this.waiting = true;
				if (item.sent > before) pause = 1000;
				await this.#sleep(pause);
			}
		}
	}

	#sleep(ms: number) {
		return new Promise<void>((resolve) => {
			const timer = setTimeout(resolve, ms);
			this.#wake = () => {
				clearTimeout(timer);
				resolve();
			};
		});
	}
}
