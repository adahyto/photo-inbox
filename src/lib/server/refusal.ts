import type { LinkCode, PhotoCode } from '../problems.ts';

/** An answer of the protocol that is not a success. The code goes to the browser, so it says nothing of the inside. */
export class Refusal extends Error {
	status: number;
	code: PhotoCode | LinkCode | 'bad-request' | 'wrong-offset' | 'photo-not-found' | 'checksum';

	constructor(status: number, code: Refusal['code']) {
		super(code);
		this.status = status;
		this.code = code;
	}
}
