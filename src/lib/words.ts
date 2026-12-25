/** 1 zdjęcie, 2 zdjęcia, 5 zdjęć, 22 zdjęcia */
export function photos(n: number): string {
	if (n === 1) return '1 zdjęcie';
	const few = n % 10 >= 2 && n % 10 <= 4 && !(n % 100 >= 12 && n % 100 <= 14);
	return `${n} ${few ? 'zdjęcia' : 'zdjęć'}`;
}

/** "z 1 zdjęcia", "z 30 zdjęć" */
export const ofPhotos = (n: number) => `z ${n} ${n === 1 ? 'zdjęcia' : 'zdjęć'}`;

/** At most three names, then how many more */
export function names(all: string[]): string {
	const short = all.map((n) => (n.length > 40 ? `${n.slice(0, 24)}…${n.slice(-12)}` : n));
	return short.length <= 3
		? short.join(', ')
		: `${short.slice(0, 3).join(', ')} i ${short.length - 3} więcej`;
}
