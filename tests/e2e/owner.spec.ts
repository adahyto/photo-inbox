import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { Store } from '../../src/lib/server/store';
import { accessToken, phonePhoto } from '../helpers';

const store = new Store(process.env.DATA_DIR!);
const header = () => ({
	'cf-access-jwt-assertion': accessToken(JSON.parse(process.env.TEST_ACCESS_KEY!))
});
const signIn = (page: Page) => page.setExtraHTTPHeaders(header());
const some = (n: number, name = 'IMG_') =>
	Promise.all(
		Array.from({ length: n }, async (_, i) => ({
			name: `${name}${i + 1}.jpg`,
			mimeType: 'image/jpeg',
			buffer: await phonePhoto(80, 60)
		}))
	);
const newLink = async (page: Page, place: string, parts?: string) => {
	await page.goto('/panel/nowy');
	await page.getByLabel('Nazwa obiektu').fill(place);
	if (parts) await page.getByLabel('Co sfotografować').fill(parts);
	await page.getByRole('button', { name: 'Utwórz link' }).click();
	await expect(page.getByRole('heading', { level: 1 })).toHaveText(place);
	return /\/p\/[a-z0-9-]{14}/.exec(await page.getByRole('main').innerText())![0];
};

test('without signing in nothing of the view opens', async ({ request }) => {
	const now = Date.now();
	const link = store.createLink({
		place: 'Tajny obiekt',
		parts: [{ name: 'Dom', hint: '' }],
		expiresAt: now + 1e8,
		deleteAt: now + 2e8
	});
	const at = `/panel/${link.id}`;
	const paths = [
		'/panel',
		'/panel/nowy',
		at,
		`${at}/zip`,
		`${at}/zdjecie/x`,
		'/panel/__data.json',
		`${at}/__data.json`,
		`${at}/`,
		'/%70anel'
	];
	for (const path of paths) {
		for (const headers of [{}, { 'cf-access-jwt-assertion': 'a.b.c' }]) {
			const answer = await request.get(path, {
				headers: headers as Record<string, string>,
				maxRedirects: 0
			});
			expect(answer.status(), path).toBeGreaterThanOrEqual(300);
			expect(await answer.text(), path).not.toContain('Tajny');
		}
	}
	for (const action of [`${at}?/remove`, `${at}?/extend`, '/panel/nowy']) {
		const answer = await request.post(action, {
			form: { place: 'x', parts: 'x' },
			headers: { origin: 'http://127.0.0.1' }
		});
		expect(answer.status(), action).toBe(403);
	}
	expect(store.clientLink(link.id)!.expiresAt).toBe(link.expiresAt);
	expect((await request.get(at, { headers: header() })).status()).toBe(200);
});

test('from a new link to the ZIP', async ({ page, browser, baseURL }) => {
	const errors: string[] = [];
	page.on('pageerror', (e) => errors.push(e.message));
	page.on('console', (m) => void (m.type() === 'error' && errors.push(m.text())));
	await signIn(page);
	const place = `Agroturystyka Zielony Parapet ${test.info().project.name}`;
	const path = await newLink(page, place, 'Dom: ogród i weranda\nŁazienka');
	await expect(page.getByText('Nie ma jeszcze zdjęć.')).toBeVisible();
	await expect(page.getByRole('link', { name: 'Pobierz ZIP' })).toHaveCount(0);

	// The client, who has not signed in anywhere
	const context = await browser.newContext({ baseURL });
	const client = await context.newPage();
	await client.goto(path);
	await expect(client.getByText('ogród i weranda')).toBeVisible();
	await client.getByLabel('Dodaj zdjęcia: Dom').setInputFiles(await some(8));
	await client.getByLabel('Dodaj zdjęcia: Łazienka').setInputFiles(await some(2));
	await expect(client.getByRole('heading', { level: 1 })).toHaveText(
		'Dziękuję, mam wszystkie 10 zdjęć'
	);
	await context.close();

	await page.reload();
	await expect(page.getByText(/^10 zdjęć, 1 MB\. Ostatnie dziś o \d\d:\d\d\./)).toBeVisible();
	const mine = page.getByRole('navigation', { name: 'Linki' }).getByRole('link', { name: place });
	await expect(mine).toContainText('10 zdjęć, do pobrania');
	const home = page.getByRole('region', { name: 'Dom' });
	await expect(home.getByRole('img')).toHaveCount(5);
	await home.getByRole('button', { name: '+3, pokaż wszystkie: Dom' }).click();
	await expect(home.getByRole('img')).toHaveCount(8);
	await home.getByRole('img').last().scrollIntoViewIfNeeded();
	await expect
		.poll(() =>
			home
				.getByRole('img')
				.evaluateAll((all) => all.every((i) => (i as HTMLImageElement).naturalWidth > 0))
		)
		.toBe(true);
	const photo = await page.request.get(
		(await home.getByRole('link').first().getAttribute('href'))!,
		{ headers: header() }
	);
	expect(photo.headers()['content-type']).toBe('image/jpeg');
	expect(photo.headers()['cache-control']).toBe('no-store');

	const download = page.waitForEvent('download');
	await page.getByRole('link', { name: 'Pobierz ZIP' }).click();
	const file = await download;
	expect(file.suggestedFilename()).toBe(`${place}.zip`);
	expect((await readFile(await file.path())).subarray(0, 2).toString()).toBe('PK');
	await page.reload();
	await expect(mine).toContainText('10 zdjęć, pobrane');
	expect(errors).toEqual([]);
});

test('a link is made longer, then deleted with its photos', async ({ page, request }) => {
	await signIn(page);
	const place = `Domki nad jeziorem ${test.info().project.name}`;
	const path = await newLink(page, place);
	const dates = page.getByText(/^Działa do/);
	const before = await dates.innerText();
	await page.getByRole('button', { name: 'Przedłuż o 14 dni' }).click();
	await expect(dates).not.toHaveText(before);
	await page.getByRole('button', { name: 'Usuń teraz' }).click();
	await page.getByRole('button', { name: 'Zostaw' }).click();
	expect((await request.get(path)).status()).toBe(200);
	await page.getByRole('button', { name: 'Usuń teraz' }).click();
	await page.getByRole('button', { name: 'Usuń link i zdjęcia' }).click();
	await expect(page.getByRole('navigation').getByText(place)).toHaveCount(0);
	expect((await request.get(path)).status()).toBe(404);
});

test('mistakes in the form are said next to the field, and nothing typed is lost', async ({
	page
}) => {
	await signIn(page);
	await page.goto('/panel/nowy');
	await page.getByLabel('Co sfotografować').fill('Pokój\npokój');
	await page.getByLabel('30 dni').check();
	await page.getByRole('button', { name: 'Utwórz link' }).click();
	await expect(page.getByText('Wpisz nazwę obiektu.')).toBeVisible();
	await expect(page.getByText('„pokój” jest dwa razy.')).toBeVisible();
	await expect(page.getByLabel('Co sfotografować')).toHaveValue('Pokój\npokój');
	await expect(page.getByLabel('30 dni')).toBeChecked();
});

test('the address is copied', async ({ page, context, baseURL }) => {
	await context.grantPermissions(['clipboard-read', 'clipboard-write']);
	await signIn(page);
	const path = await newLink(page, `Stary Młyn ${test.info().project.name}`);
	await page.getByRole('button', { name: 'Kopiuj' }).click();
	await expect(page.getByText('Skopiowano')).toBeVisible();
	expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(baseURL + path);
});

test('WCAG 2.2 AA, 320 px and touch targets', async ({ page }) => {
	await signIn(page);
	const look = async (state: string) => {
		const tags = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'];
		const axe = await new AxeBuilder({ page }).withTags(tags).analyze();
		expect(axe.violations.map((v) => `${state}: ${v.id} ${v.nodes[0].target}`)).toEqual([]);
		const before = page.viewportSize()!;
		await page.setViewportSize({ width: 320, height: 700 });
		const { wide, small } = await page.evaluate(() => ({
			wide: document.documentElement.scrollWidth - document.documentElement.clientWidth,
			small: [...document.querySelectorAll('button, .btn, header a, nav a, .days label')]
				.filter((e) => e.getClientRects().length && e.getBoundingClientRect().height < 44)
				.map((e) => e.textContent)
		}));
		expect(wide, state).toBe(0);
		expect(small, state).toEqual([]);
		await page.setViewportSize(before);
	};
	await page.goto('/panel/nowy');
	await look('new');
	const path = await newLink(page, `${'Długanazwa'.repeat(7)} ${test.info().project.name}`);
	await look('empty link');
	await page.goto(path);
	await page
		.getByLabel('Dodaj zdjęcia: Pokój 1')
		.setInputFiles(await some(7, 'zdjęcie-o-długiej-nazwie-'));
	await expect(page.getByRole('heading', { level: 1 })).toHaveText(
		'Dziękuję, mam wszystkie 7 zdjęć'
	);
	await page.goBack();
	await page.reload();
	await expect(page.getByRole('link', { name: 'Pobierz ZIP' })).toBeVisible();
	await look('link with photos');
	await page.getByRole('button', { name: 'Usuń teraz' }).click();
	await look('dialog');
});
