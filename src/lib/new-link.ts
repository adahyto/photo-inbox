export const DAYS = [7, 14, 30] as const;

export type Wanted = { place: string; parts: { name: string; hint: string }[]; days: number };

/** What was typed in the form for a new link, or what to correct in it */
export function readNewLink(form: {
	place: string;
	parts: string;
	days: string;
}): { ok: true; link: Wanted } | { ok: false; place?: string; parts?: string } {
	const place = form.place.trim().replace(/\s+/g, ' ');
	const parts = form.parts
		.split('\n')
		.map((line) => line.trim().replace(/\s+/g, ' '))
		.filter(Boolean)
		.map((line) => {
			const [name, ...hint] = line.split(':');
			return { name: name.trim(), hint: hint.join(':').trim() };
		});
	const problems: { place?: string; parts?: string } = {};
	if (!place) problems.place = 'Wpisz nazwę obiektu.';
	else if (place.length > 80) problems.place = 'Nazwa może mieć najwyżej 80 znaków.';
	const names = parts.map((p) => p.name.toLowerCase());
	const twice = parts.find((p, i) => names.indexOf(p.name.toLowerCase()) !== i);
	if (!parts.length) problems.parts = 'Wpisz co najmniej jedną rzecz do sfotografowania.';
	else if (parts.length > 20) problems.parts = 'Najwyżej 20 linii.';
	else if (parts.some((p) => !p.name)) problems.parts = 'Przed dwukropkiem musi być nazwa.';
	else if (parts.some((p) => p.name.length > 60))
		problems.parts = 'Nazwa w linii może mieć najwyżej 60 znaków.';
	else if (parts.some((p) => p.hint.length > 120))
		problems.parts = 'Podpowiedź może mieć najwyżej 120 znaków.';
	else if (twice) problems.parts = `„${twice.name}” jest dwa razy.`;
	if (problems.place || problems.parts) return { ok: false, ...problems };
	const days = Number(form.days);
	return { ok: true, link: { place, parts, days: DAYS.find((d) => d === days) ?? 14 } };
}
