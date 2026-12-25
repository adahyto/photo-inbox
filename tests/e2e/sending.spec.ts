import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import sharp from 'sharp';
import { Store } from '../../src/lib/server/store';
import { phonePhoto } from '../helpers';

const dataDir = process.env.DATA_DIR!;
const store = new Store(dataDir);
const DAY = 86400_000;

/** A link as given to a client */
function clientLink(expiresIn = 14 * DAY) {
	const now = Date.now();
	return store.createLink({
		place: 'Domki nad jeziorem',
		parts: [
			{ name: 'Jezioro i pomost', hint: 'Widok z brzegu, pomost, łódka' },
			{ name: 'Domek dla dwojga', hint: '' }
		],
		expiresAt: now + expiresIn,
		deleteAt: now + 44 * DAY
	});
}

type Pick = { name: string; mimeType: string; buffer: Buffer };
const jpeg = (name: string, buffer: Buffer): Pick => ({ name, mimeType: 'image/jpeg', buffer });
const some = async (n: number, prefix = 'IMG_') =>
	Promise.all(
		Array.from({ length: n }, async (_, i) => jpeg(`${prefix}${i + 1}.jpg`, await phonePhoto()))
	);

/** Errors of the page and what its CSP blocked */
function watch(page: Page) {
	const seen: string[] = [];
	page.on('pageerror', (e) => seen.push(e.message));
	page.on('console', (m) => void (m.type() === 'error' && seen.push(m.text())));
	return seen;
}
const h1 = (page: Page) => page.getByRole('heading', { level: 1 });
const choose = (page: Page, part: string, files: Pick[]) =>
	page.getByLabel(`Dodaj zdjęcia: ${part}`).setInputFiles(files);

test('a client sends photos to two parts, comes back and adds one more', async ({ page }) => {
	const errors = watch(page);
	const link = clientLink();
	const response = await page.goto(`/p/${link.key}`);
	expect(response!.headers()['x-robots-tag']).toBe('noindex');
	expect(response!.headers()['cache-control']).toBe('no-store');
	expect(response!.headers()['set-cookie']).toBeUndefined();
	await expect(h1(page)).toHaveText('Zdjęcia do Państwa strony');
	await expect(page.getByText('Domki nad jeziorem')).toBeVisible();
	const photos = await some(5);
	await choose(page, 'Jezioro i pomost', photos.slice(0, 3));
	await choose(page, 'Domek dla dwojga', photos.slice(3));
	await expect(h1(page)).toHaveText('Dziękuję, mam wszystkie 5 zdjęć');
	await expect(page.getByRole('region', { name: 'Wysłane zdjęcia' }).locator('li')).toHaveText([
		'Jezioro i pomost 3',
		'Domek dla dwojga 2'
	]);

	// On the disk: the same picture, without the place
	const dir = join(dataDir, 'photos', String(link.id));
	const saved = (await readdir(dir)).filter((f) => f.endsWith('.jpeg'));
	expect(saved).toHaveLength(5);
	for (const f of saved)
		expect((await sharp(await readFile(join(dir, f))).metadata()).exif).toBeUndefined();

	await page.reload();
	await expect(h1(page)).toHaveText('Dziękuję, mam 5 zdjęć');
	await page.getByRole('button', { name: 'Dodaj więcej zdjęć' }).click();
	await expect(page.getByText('wysłane: 3')).toBeVisible();
	// One new and one that is there already
	await choose(page, 'Jezioro i pomost', [photos[0], ...(await some(1, 'NOWE_'))]);
	await expect(h1(page)).toHaveText('Dziękuję, mam wszystkie 6 zdjęć');
	expect(await page.evaluate(() => localStorage.length)).toBe(0);
	expect(await page.context().cookies()).toEqual([]);
	expect(errors).toEqual([]);
});

test('the connection drops halfway through a photo and sending goes on from there', async ({
	page,
	context
}) => {
	const link = clientLink();
	await page.goto(`/p/${link.key}`);
	// Large enough for several pieces
	const big = jpeg('IMG_big.jpg', await phonePhoto(2200, 1600));
	expect(big.buffer.length).toBeGreaterThan(2_500_000);
	const pieces: number[] = [];
	let cut = true;
	await page.route('**/upload/*', async (route) => {
		const offset = Number(route.request().headers()['upload-offset']);
		if (cut && offset > 0) {
			cut = false;
			await context.setOffline(true);
			return route.abort('internetdisconnected');
		}
		pieces.push(offset);
		return route.continue();
	});
	await choose(page, 'Jezioro i pomost', [big]);
	await expect(page.getByRole('status').filter({ hasText: 'Brak internetu' })).toBeVisible();
	await expect(h1(page)).toHaveText('Wysłane 0 z 1 zdjęcia');
	expect(Number(await page.getByRole('progressbar').getAttribute('aria-valuenow'))).toBeGreaterThan(
		0
	);
	await context.setOffline(false);
	await expect(h1(page)).toHaveText('Dziękuję, mam 1 zdjęcie');
	await expect(page.getByText('Brak internetu')).toHaveCount(0);
	// The start was sent once
	expect(pieces.filter((p) => p === 0)).toHaveLength(1);
	expect(new Set(pieces).size).toBe(pieces.length);
});

test('the page is closed halfway: the same photo chosen again sends only the rest', async ({
	page
}) => {
	const link = clientLink();
	await page.goto(`/p/${link.key}`);
	const big = jpeg('IMG_big.jpg', await phonePhoto(2200, 1600));
	await page.route('**/upload/*', (route) =>
		route.request().headers()['upload-offset'] === '0' ? route.continue() : undefined
	);
	const first = page.waitForResponse((r) => r.request().method() === 'PATCH' && r.ok());
	await choose(page, 'Domek dla dwojga', [big]);
	await first;
	page.on('dialog', (d) => d.accept());
	await page.goto('about:blank');
	await page.unrouteAll({ behavior: 'ignoreErrors' });

	const offsets: number[] = [];
	page.on('request', (r) => {
		if (r.method() === 'PATCH') offsets.push(Number(r.headers()['upload-offset']));
	});
	await page.goto(`/p/${link.key}`);
	await expect(page.getByText('Nie doszły do końca: IMG_big.jpg')).toBeVisible();
	await choose(page, 'Domek dla dwojga', [big]);
	await expect(h1(page)).toHaveText('Dziękuję, mam 1 zdjęcie');
	expect(offsets[0]).toBeGreaterThan(0);
});

test('files that are refused are named with the reason, the rest arrives', async ({ page }) => {
	const link = clientLink();
	await page.goto(`/p/${link.key}`);
	const [good, twin] = await some(2);
	const broken = Buffer.concat([good.buffer.subarray(0, 2000), Buffer.alloc(3000, 7)]);
	await choose(page, 'Jezioro i pomost', [
		good,
		{ ...good, name: 'kopia.jpg' },
		twin,
		{ name: 'cennik.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.7') },
		{
			name: 'IMG_7.HEIC',
			mimeType: 'image/heic',
			buffer: Buffer.from('\0\0\0\x18ftypheic\0\0\0\0')
		},
		jpeg('uszkodzone.jpg', broken),
		jpeg('ogromne.jpg', Buffer.concat([good.buffer, Buffer.alloc(25 * 1024 * 1024)]))
	]);
	await expect(h1(page)).toHaveText('Dziękuję, mam 2 zdjęcia');
	const refused = page.getByRole('region', { name: 'Niewysłane pliki' });
	await expect(refused).toContainText('cennik.pdf, uszkodzone.jpg: to nie jest zdjęcie');
	await expect(refused).toContainText('IMG_7.HEIC: tego formatu (HEIC) nie odczytam');
	await expect(refused).toContainText('ogromne.jpg: za duży plik');
	await expect(refused).toContainText('najwyżej 25 MB');
});

test('a client deletes everything, also after the link has expired', async ({ page }) => {
	const link = clientLink();
	await page.goto(`/p/${link.key}`);
	await choose(page, 'Jezioro i pomost', await some(2));
	await expect(h1(page)).toHaveText('Dziękuję, mam wszystkie 2 zdjęcia');
	await page.getByRole('button', { name: 'Usuń wszystkie moje zdjęcia' }).click();
	await page.getByRole('button', { name: 'Zostaw' }).click();
	await expect(page.getByRole('dialog')).toBeHidden();
	store.db.prepare('UPDATE links SET expiresAt = ? WHERE id = ?').run(Date.now() - 1000, link.id);
	await page.reload();
	await expect(h1(page)).toHaveText('Ten link już nie działa');
	await expect(page.getByRole('link', { name: 'Napisz: kontakt@example.com' })).toBeVisible();
	await expect(page.getByText('Mam od Państwa 2 zdjęcia')).toBeVisible();
	await page.getByRole('button', { name: 'Usuń wszystkie moje zdjęcia' }).click();
	await page.getByRole('button', { name: 'Usuń zdjęcia', exact: true }).click();
	await expect(page.getByRole('dialog')).toBeHidden();
	await expect(page.getByText('Mam od Państwa')).toHaveCount(0);
	expect(await readdir(join(dataDir, 'photos', String(link.id)))).toEqual([]);
});

test('the link expires while photos are being sent', async ({ page }) => {
	const link = clientLink();
	await page.goto(`/p/${link.key}`);
	store.db.prepare('UPDATE links SET expiresAt = ? WHERE id = ?').run(Date.now() - 1000, link.id);
	await choose(page, 'Jezioro i pomost', await some(2));
	await expect(h1(page)).toHaveText('Ten link już nie działa');
});

test('the demo, from the first page', async ({ page }) => {
	const errors = watch(page);
	await page.goto('/');
	await page.getByRole('button', { name: 'Wypróbuj demo' }).click();
	await expect(page).toHaveURL(/\/p\/[a-z0-9-]{14}$/);
	await expect(page.getByText('To jest demo.')).toBeVisible();
	await choose(page, 'Łazienka', await some(11));
	await expect(h1(page)).toHaveText('Dziękuję, mam 10 zdjęć');
	await expect(page.getByText('Ten link przyjmuje 10 zdjęć.')).toBeVisible();
	// The browser reports the refused request itself; nothing else may go wrong
	expect(errors.filter((e) => !e.includes('413'))).toEqual([]);
});

test('no page gives the photos back', async ({ request }) => {
	const link = clientLink();
	const { id } = store.parts(link.id)[0];
	const photo = { id: crypto.randomUUID(), partId: id, sha256: 'a'.repeat(64), name: 'x', size: 9 };
	store.addPhoto({ ...photo, createdAt: Date.now() });
	for (const path of [
		'photos',
		`photos/${photo.id}`,
		`upload/${photo.id}`,
		`upload/${photo.id}.jpeg`
	]) {
		expect([404, 405], path).toContain((await request.get(`/p/${link.key}/${path}`)).status());
	}
});

test('search engines: the first page is for them, links are not', async ({ request, baseURL }) => {
	const html = await (await request.get('/')).text();
	expect(html).toContain(`<link rel="canonical" href="${baseURL}/"`);
	expect(JSON.parse(/ld\+json">(.*?)<\/script>/.exec(html)![1])['@type']).toBe('WebApplication');
	const image = await request.get('/og.png');
	const { width, height } = await sharp(await image.body()).metadata();
	expect([width, height]).toEqual([1200, 630]);
	expect(await (await request.get('/sitemap.xml')).text()).toContain(`${baseURL}/prywatnosc`);
	expect(await (await request.get('/health')).json()).toMatchObject({
		status: 'ok',
		acceptsPhotos: true
	});
});

test('WCAG 2.2 AA, 320 px and touch targets in every state', async ({ page }) => {
	const look = async (state: string) => {
		const tags = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'];
		const axe = await new AxeBuilder({ page }).withTags(tags).analyze();
		expect(axe.violations.map((v) => `${state}: ${v.id} ${v.nodes[0].target}`)).toEqual([]);
		const before = page.viewportSize()!;
		await page.setViewportSize({ width: 320, height: 700 });
		const { wide, small } = await page.evaluate(() => ({
			wide: document.documentElement.scrollWidth - document.documentElement.clientWidth,
			small: [...document.querySelectorAll('button, .btn, label')]
				.filter((e) => e.getClientRects().length && e.getBoundingClientRect().height < 44)
				.map((e) => e.textContent)
		}));
		expect(wide, state).toBe(0);
		expect(small, state).toEqual([]);
		await page.setViewportSize(before);
	};
	for (const path of ['/', '/prywatnosc', '/nie-ma']) {
		await page.goto(path);
		await look(path);
	}
	const link = clientLink();
	await page.goto(`/p/${link.key}`);
	await expect(page.getByLabel('Dodaj zdjęcia: Jezioro')).toBeAttached();
	await look('choose');
	await page.route('**/upload', (route) => route.abort());
	await choose(page, 'Domek dla dwojga', [
		{
			name: 'bardzo-długa-nazwa-'.repeat(6) + '.pdf',
			mimeType: 'application/pdf',
			buffer: Buffer.from('%PDF')
		},
		...(await some(6))
	]);
	await expect(page.getByText('Nie ma połączenia z serwerem')).toBeVisible();
	await look('sending');
	await page.unrouteAll();
	await expect(h1(page)).toHaveText('Dziękuję, mam 6 zdjęć', { timeout: 15_000 });
	await look('done');
	await page.getByRole('button', { name: 'Usuń wszystkie moje zdjęcia' }).click();
	await look('dialog');
});

test('the keyboard: "skip to content" first, and choosing photos has a visible focus', async ({
	page,
	isMobile
}) => {
	test.skip(isMobile, 'a keyboard');
	const link = clientLink();
	await page.goto(`/p/${link.key}`);
	await page.keyboard.press('Tab');
	await expect(page.getByRole('link', { name: 'Przejdź do treści' })).toBeFocused();
	await page.keyboard.press('Enter');
	await expect(page.locator('main')).toBeFocused();
	await page.keyboard.press('Tab');
	await expect(page.getByLabel('Dodaj zdjęcia: Jezioro')).toBeFocused();
	await expect(page.locator('label').first()).toHaveCSS('outline-width', '3px');
});
