/*
 * Metadata cut out of a photo without compressing it again: where it was taken (GPS), the phone, the date, previews.
 * Only what is needed to show the picture is copied, so a kind of metadata that nobody has thought of yet goes too.
 * What follows the end of the picture is dropped as well: phones put a short film or a second picture there.
 */
import { Refusal } from './refusal.ts';
import type { Format } from '../sniff.ts';

const broken = () => new Refusal(422, 'not-a-photo');

/** An EXIF block with nothing but how the phone was held */
function orientationExif(orientation: number): Buffer {
	const tiff = Buffer.from('4d4d002a00000008000101120003000000010000000000000000', 'hex');
	tiff.writeUInt16BE(orientation, 18);
	const body = Buffer.concat([Buffer.from('Exif\0\0', 'latin1'), tiff]);
	const head = Buffer.from([0xff, 0xe1, 0, 0]);
	head.writeUInt16BE(body.length + 2, 2);
	return Buffer.concat([head, body]);
}

function keepJpegSegment(marker: number, body: Buffer): boolean {
	if (marker === 0xe0) return body.toString('latin1', 0, 5) === 'JFIF\0';
	if (marker === 0xe2) return body.toString('latin1', 0, 12) === 'ICC_PROFILE\0';
	if (marker === 0xee) return body.toString('latin1', 0, 5) === 'Adobe';
	// The other APPn, comments, and the reserved JPGn
	return !(marker >= 0xe1 && marker <= 0xef) && !(marker >= 0xf0 && marker <= 0xfe);
}

function cleanJpeg(b: Buffer, orientation: number): Buffer {
	const out: Buffer[] = [b.subarray(0, 2)];
	if (orientation > 1) out.push(orientationExif(orientation));
	let at = 2;
	for (;;) {
		if (b[at] !== 0xff) throw broken();
		while (b[at + 1] === 0xff) at++;
		const marker = b[at + 1];
		if (marker === undefined) throw broken();
		if (marker === 0xd9) {
			out.push(Buffer.from([0xff, 0xd9]));
			return Buffer.concat(out);
		}
		if (at + 4 > b.length) throw broken();
		const length = b.readUInt16BE(at + 2);
		const end = at + 2 + length;
		if (length < 2 || end > b.length) throw broken();
		if (keepJpegSegment(marker, b.subarray(at + 4, end))) out.push(b.subarray(at, end));
		at = end;
		if (marker !== 0xda) continue;
		// The picture itself, up to the next marker (a progressive photo has several scans)
		let next = at;
		for (;;) {
			next = b.indexOf(0xff, next);
			if (next < 0 || next + 1 >= b.length) throw broken();
			const m = b[next + 1];
			if (m === 0 || (m >= 0xd0 && m <= 0xd7)) next += 2;
			else if (m === 0xff) next += 1;
			else break;
		}
		out.push(b.subarray(at, next));
		at = next;
	}
}

const PNG_KEEP = new Set([
	'IHDR',
	'PLTE',
	'IDAT',
	'IEND',
	'tRNS',
	'cHRM',
	'gAMA',
	'iCCP',
	'sBIT',
	'sRGB',
	'cICP',
	'pHYs'
]);

function cleanPng(b: Buffer): Buffer {
	const out: Buffer[] = [b.subarray(0, 8)];
	for (let at = 8; at + 12 <= b.length;) {
		const end = at + 12 + b.readUInt32BE(at);
		if (end > b.length) throw broken();
		const type = b.toString('latin1', at + 4, at + 8);
		if (PNG_KEEP.has(type)) out.push(b.subarray(at, end));
		if (type === 'IEND') return Buffer.concat(out);
		at = end;
	}
	throw broken();
}

function cleanWebp(b: Buffer): Buffer {
	const out: Buffer[] = [];
	const size = Math.min(b.length, 8 + b.readUInt32LE(4));
	for (let at = 12; at + 8 <= size;) {
		const length = b.readUInt32LE(at + 4);
		const end = at + 8 + length;
		if (end > size) throw broken();
		const type = b.toString('latin1', at, at + 4);
		if (['VP8 ', 'VP8L', 'VP8X', 'ALPH', 'ICCP'].includes(type)) {
			const chunk = Buffer.from(b.subarray(at, end));
			// "This file has EXIF, XMP, an animation": not any more
			if (type === 'VP8X' && length > 0) chunk[8] &= ~(0x08 | 0x04 | 0x02);
			out.push(chunk);
			if (length % 2) out.push(Buffer.from([0]));
		}
		at = end + (length % 2);
	}
	const body = Buffer.concat(out);
	const head = Buffer.from('RIFF\0\0\0\0WEBP', 'latin1');
	head.writeUInt32LE(body.length + 4, 4);
	return Buffer.concat([head, body]);
}

export function withoutMetadata(photo: Buffer, format: Format, orientation = 1): Buffer {
	if (format === 'jpeg') return cleanJpeg(photo, orientation);
	return format === 'png' ? cleanPng(photo) : cleanWebp(photo);
}
