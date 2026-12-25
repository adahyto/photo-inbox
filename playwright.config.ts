import { defineConfig, devices } from '@playwright/test';
import { generateKeyPairSync } from 'node:crypto';
import { certsUrl } from './tests/helpers';

const PORT = Number(process.env.E2E_PORT ?? 4173);
const ORIGIN = `http://127.0.0.1:${PORT}`;
/** The tests make links for clients straight in the app's database */
process.env.DATA_DIR ??= `test-results/data-${PORT}-${Date.now()}`;
/** The key that signs the owner's way in, as Cloudflare Access does in production */
process.env.TEST_ACCESS_KEY ??= JSON.stringify(
	generateKeyPairSync('rsa', { modulusLength: 2048 }).privateKey.export({ format: 'jwk' })
);

export default defineConfig({
	testDir: 'tests/e2e',
	fullyParallel: true,
	forbidOnly: !!process.env.CI,
	retries: process.env.CI ? 1 : 0,
	reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
	use: { baseURL: ORIGIN, locale: 'pl-PL', trace: 'retain-on-failure' },
	projects: [
		{ name: 'desktop', use: { ...devices['Desktop Chrome'], locale: 'pl-PL' } },
		{
			name: 'phone',
			use: { ...devices['Galaxy S9+'], locale: 'pl-PL', viewport: { width: 360, height: 740 } }
		}
	],
	// The app as built for production, with its limits
	webServer: {
		command: 'npm run build && node --disable-warning=ExperimentalWarning build',
		url: `${ORIGIN}/health`,
		timeout: 180_000,
		env: {
			PORT: String(PORT),
			HOST: '127.0.0.1',
			ORIGIN,
			DATA_DIR: process.env.DATA_DIR,
			BODY_SIZE_LIMIT: '6M',
			DEMO_PER_HOUR: '100',
			CONTACT_EMAIL: 'kontakt@example.com',
			ACCESS_TEAM: 'example',
			ACCESS_AUD: 'photos',
			ACCESS_EMAILS: 'owner@example.com',
			ACCESS_CERTS_URL: certsUrl(JSON.parse(process.env.TEST_ACCESS_KEY))
		},
		reuseExistingServer: !process.env.CI
	}
});
