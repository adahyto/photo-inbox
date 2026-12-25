/*
 * Why a photo, or a whole link, was refused. The server answers with the code (`{"error": "too-big"}`), the page says
 * it in words. Anything else that goes wrong is a reason to try again, not to refuse.
 */
export const PHOTO_CODES = [
	'not-a-photo',
	'heic',
	'too-big',
	'too-many-pixels',
	'too-many',
	'link-full',
	'no-space'
] as const;
export const LINK_CODES = ['link-expired', 'link-not-found'] as const;

export type PhotoCode = (typeof PHOTO_CODES)[number];
export type LinkCode = (typeof LINK_CODES)[number];
/** The last two are noticed by the page itself */
export type Problem = PhotoCode | 'unreadable' | 'server';

export type Limits = { photos: number; photoMb: number; linkMb: number; demo: boolean };

export function describe(problem: Problem, limits: Limits): { what: string; help: string } {
	switch (problem) {
		case 'not-a-photo':
			return {
				what: 'to nie jest zdjęcie',
				help: 'Tu można wysłać tylko zdjęcia. Dokumenty proszę przesłać mailem.'
			};
		case 'heic':
			return {
				what: 'tego formatu (HEIC) nie odczytam',
				help: 'W iPhonie proszę wybrać je z biblioteki zdjęć, a nie z Plików.'
			};
		case 'too-big':
			return {
				what: 'za duży plik',
				help: `Jedno zdjęcie może mieć najwyżej ${limits.photoMb} MB.`
			};
		case 'too-many-pixels':
			return {
				what: 'za duże wymiary',
				help: 'Proszę wysłać to zdjęcie w mniejszej rozdzielczości.'
			};
		case 'too-many':
			return { what: 'to już ponad limit', help: `Ten link przyjmuje ${limits.photos} zdjęć.` };
		case 'link-full':
			return {
				what: 'to już ponad limit',
				help: `Ten link przyjmuje razem ${limits.linkMb >= 1024 ? `${Math.floor(limits.linkMb / 1024)} GB` : `${limits.linkMb} MB`}.`
			};
		case 'no-space':
			return {
				what: 'nie ma teraz miejsca',
				help: limits.demo
					? 'Demo jest zajęte. Proszę spróbować za kwadrans.'
					: 'Proszę spróbować później albo dać mi znać.'
			};
		case 'unreadable':
			return { what: 'nie da się odczytać', help: 'Proszę wybrać ten plik jeszcze raz.' };
		case 'server':
			return { what: 'nie udało się wysłać', help: 'Proszę wybrać ten plik jeszcze raz.' };
	}
}
