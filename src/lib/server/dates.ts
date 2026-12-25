const parts = new Intl.DateTimeFormat('en-CA', {
	timeZone: 'Europe/Warsaw',
	hourCycle: 'h23',
	year: 'numeric',
	month: '2-digit',
	day: '2-digit',
	hour: '2-digit',
	minute: '2-digit'
});

/**
 * 23:59 in Poland, so many days from the day of `from`. "Until 15 January" is then true for all of that day, also
 * when the clocks change on the way.
 */
export function endOfDay(from: number, days: number): number {
	const [year, month, day] = parts.format(from).split(/\D+/).map(Number);
	const utc = Date.UTC(year, month - 1, day + days, 23, 59);
	const summer = utc - 2 * 3600_000;
	return /23:59$/.test(parts.format(summer)) ? summer : utc - 3600_000;
}
