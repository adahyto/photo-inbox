<script lang="ts">
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import Icon from '$lib/components/Icon.svelte';

	let { data, form } = $props();

	const title = 'Prześlij zdjęcia: jeden link zamiast załączników';
	const description =
		'Link, przez który klient wysyła zdjęcia z telefonu: bez konta i aplikacji, z wznawianiem po utracie zasięgu. GPS znika, a zdjęcia kasują się na czas.';
	const origin = $derived(page.url.origin);
	const about = $derived(
		JSON.stringify({
			'@context': 'https://schema.org',
			'@type': 'WebApplication',
			name: 'Prześlij zdjęcia',
			url: `${origin}/`,
			description,
			inLanguage: 'pl',
			applicationCategory: 'MultimediaApplication',
			operatingSystem: 'Any',
			license: 'https://opensource.org/license/mit',
			offers: { '@type': 'Offer', price: 0, priceCurrency: 'PLN' }
		})
	);
</script>

<svelte:head>
	<title>{title}</title>
	<meta name="description" content={description} />
	<link rel="canonical" href="{origin}/" />
	<meta property="og:type" content="website" />
	<meta property="og:locale" content="pl_PL" />
	<meta property="og:title" content={title} />
	<meta property="og:description" content={description} />
	<meta property="og:url" content="{origin}/" />
	<meta property="og:image" content="{origin}/og.png" />
	<meta property="og:image:width" content="1200" />
	<meta property="og:image:height" content="630" />
	<meta name="twitter:card" content="summary_large_image" />
	<!-- eslint-disable-next-line svelte/no-at-html-tags -- our own text, no input -->
	{@html `<script type="application/ld+json">${about}</` + 'script>'}
</svelte:head>

<main id="main" tabindex="-1" class="container stack">
	<h1>Zdjęcia od klienta przez jeden link</h1>
	<p class="lead">
		Klient otwiera link w&nbsp;telefonie, wybiera zdjęcia i&nbsp;to wszystko. Bez konta, bez
		aplikacji i&nbsp;bez maila z&nbsp;dwudziestoma załącznikami.
	</p>
	<form method="POST">
		<button class="btn main">Wypróbuj demo</button>
		<p class="muted">
			Do {data.photos} zdjęć po {data.photoMb} MB. Nikt ich nie zobaczy, a&nbsp;po {data.minutes} minutach
			się skasują.
		</p>
		{#if form?.busy}
			<p role="alert" class="danger">
				To już kilka prób w&nbsp;ciągu godziny. Proszę spróbować później.
			</p>
		{/if}
	</form>
	<section class="card" aria-labelledby="what">
		<h2 id="what">Co się dzieje po drodze</h2>
		<ul>
			<li>
				<Icon name="check" /> Gdy zniknie zasięg, wysyłanie samo rusza od miejsca, w&nbsp;którym stanęło.
			</li>
			<li><Icon name="check" /> Serwer sprawdza, czy plik naprawdę jest zdjęciem.</li>
			<li>
				<Icon name="check" /> Miejsce zrobienia (GPS) znika, a&nbsp;jakość zdjęcia zostaje bez zmian.
			</li>
			<li>
				<Icon name="check" /> Link wygasa, a&nbsp;zdjęcia kasują się w&nbsp;zapowiedzianym dniu.
			</li>
		</ul>
	</section>
	<p>
		Kod jest otwarty: <a href="https://github.com/adahyto/photo-inbox">photo-inbox na GitHubie</a>.
		Powstał dla
		<a href="https://rezerwi.pl">rezerwi.pl</a>, systemu rezerwacji dla małych obiektów.
	</p>
	<p><a href={resolve('/prywatnosc')}>Prywatność</a></p>
</main>

<style>
	form {
		display: flex;
		flex-direction: column;
		gap: 10px;
	}
	ul {
		display: flex;
		flex-direction: column;
		gap: 10px;
	}
	li {
		display: flex;
		gap: 10px;
	}
	li :global(svg) {
		margin-top: 2px;
		color: var(--accent);
	}
</style>
