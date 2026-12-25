import sharp from 'sharp';
import { sniff, type Format } from '../sniff.ts';
import { withoutMetadata } from './clean.ts';
import { Refusal } from './refusal.ts';

// Photos come from strangers: one at a time, one thread, nothing kept between them
sharp.cache(false);
sharp.concurrency(1);

/** 108 megapixels is the most that common phones write; a progressive photo is held in memory whole, so fewer */
const MAX_PIXELS = 110e6;
const MAX_PIXELS_PROGRESSIVE = 40e6;

export type Checked = {
	photo: Buffer;
	thumbnail: Buffer;
	format: Format;
	width: number;
	height: number;
};

/** The photo without its metadata, and proof that it is a photo: all of it was decoded for the thumbnail */
async function check(raw: Buffer): Promise<Checked> {
	const format = sniff(raw);
	if (format === 'heic') throw new Refusal(422, 'heic');
	// Only these three ever reach the decoder: no SVG, no PDF
	if (!format) throw new Refusal(422, 'not-a-photo');
	try {
		const meta = await sharp(raw, { limitInputPixels: false }).metadata();
		const pixels = meta.width * meta.height;
		if (pixels > (meta.isProgressive ? MAX_PIXELS_PROGRESSIVE : MAX_PIXELS)) {
			throw new Refusal(422, 'too-many-pixels');
		}
		if (meta.format !== format || (meta.pages ?? 1) > 1) throw new Refusal(422, 'not-a-photo');
		const photo = withoutMetadata(raw, format, meta.orientation);
		const thumbnail = await sharp(photo, {
			limitInputPixels: MAX_PIXELS,
			sequentialRead: true,
			failOn: 'error'
		})
			.autoOrient()
			.resize(480, 360, { fit: 'inside', withoutEnlargement: true })
			.webp({ quality: 72 })
			.timeout({ seconds: 30 })
			.toBuffer();
		const { width, height } = meta.autoOrient;
		return { photo, thumbnail, format, width, height };
	} catch (e) {
		if (e instanceof Refusal) throw e;
		throw new Refusal(422, 'not-a-photo');
	}
}

let last: Promise<unknown> = Promise.resolve();

export function checkPhoto(raw: Buffer): Promise<Checked> {
	const result = last.then(() => check(raw));
	last = result.catch(() => {});
	return result;
}
