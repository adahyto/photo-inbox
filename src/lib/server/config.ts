const MB = 1024 * 1024;

export type Limits = { photos: number; photoBytes: number; linkBytes: number; totalBytes: number };
export type Config = {
	dataDir: string;
	brand: string;
	operator: string;
	contact: string;
	/** For links given to clients, and separately for the demo, so that visitors cannot use up the clients' space */
	limits: Limits;
	demo: Limits & { minutes: number; perHour: number };
	/** Photos are refused when the disk would have less than this left */
	minFreeBytes: number;
	/** Uploads that were never finished */
	partialHours: number;
};

/** Settings from the environment (.env.example). A wrong one stops the start instead of being guessed. */
export function readConfig(env: Record<string, string | undefined>): Config {
	const number = (name: string, fallback: number) => {
		const value = env[name]?.trim() ? Number(env[name]) : fallback;
		if (!Number.isFinite(value) || value <= 0) throw new Error(`${name} must be a number above 0`);
		return value;
	};
	const text = (name: string, fallback: string) => env[name]?.trim() || fallback;
	return {
		dataDir: text('DATA_DIR', 'data'),
		brand: text('BRAND', 'Prześlij zdjęcia'),
		operator: text('OPERATOR', 'właściciel tej strony'),
		contact: text('CONTACT_EMAIL', 'kontakt@example.com'),
		limits: {
			photos: number('LINK_PHOTOS', 100),
			photoBytes: number('PHOTO_MB', 25) * MB,
			linkBytes: number('LINK_MB', 1024) * MB,
			totalBytes: number('TOTAL_MB', 10 * 1024) * MB
		},
		demo: {
			photos: 10,
			photoBytes: 10 * MB,
			linkBytes: 100 * MB,
			totalBytes: number('DEMO_TOTAL_MB', 500) * MB,
			minutes: number('DEMO_MINUTES', 15),
			perHour: number('DEMO_PER_HOUR', 5)
		},
		minFreeBytes: number('MIN_FREE_MB', 1024) * MB,
		partialHours: 24
	};
}
