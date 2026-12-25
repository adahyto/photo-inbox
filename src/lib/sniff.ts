export type Format = 'jpeg' | 'png' | 'webp';

const text = (b: Uint8Array, from: number, to: number) =>
	String.fromCharCode(...b.subarray(from, to));

/** What the first bytes say; neither the name nor the type given by a browser is trusted */
export function sniff(b: Uint8Array): Format | 'heic' | null {
	if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'jpeg';
	if (text(b, 0, 8) === '\x89PNG\r\n\x1a\n') return 'png';
	if (text(b, 0, 4) === 'RIFF' && text(b, 8, 12) === 'WEBP') return 'webp';
	if (text(b, 4, 8) === 'ftyp' && /^(hei|hev|mif1|msf1)/.test(text(b, 8, 12))) return 'heic';
	return null;
}
