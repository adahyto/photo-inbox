<script lang="ts">
	import { invalidateAll } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import { onMount } from 'svelte';
	import Icon from '$lib/components/Icon.svelte';
	import PickPhotos from '$lib/components/PickPhotos.svelte';
	import Problems from '$lib/components/Problems.svelte';
	import SendingPart from '$lib/components/SendingPart.svelte';
	import { Queue } from '$lib/queue.svelte';
	import { names, ofPhotos, photos } from '$lib/words';

	let { data } = $props();

	const here = `/p/${page.params.key}`;
	// svelte-ignore state_referenced_locally
	const queue = new Queue(`${here}/upload`, data.limits.photoMb * 1024 * 1024, ended);
	let adding = $state(false);
	/** Nothing works before the page has started; a file chosen earlier would be lost */
	let started = $state(false);
	let online = $state(true);
	let said = $state('');
	let removing = $state(false);
	let removeFailed = $state(false);
	let dialog = $state<HTMLDialogElement>();

	const refused = $derived(queue.items.filter((i) => i.state === 'refused'));
	const view = $derived(
		queue.active
			? 'sending'
			: !data.open
				? 'expired'
				: adding || !data.ready || data.unfinished.length
					? 'choose'
					: 'done'
	);
	const title = $derived(
		{
			choose: 'Zdjęcia do Państwa strony',
			sending: `Wysłane ${queue.sent} ${ofPhotos(queue.accepted.length)}`,
			done: `Dziękuję, mam ${queue.sent && !refused.length && data.ready > 1 ? 'wszystkie ' : ''}${photos(data.ready)}`,
			expired: 'Ten link już nie działa'
		}[view]
	);

	const unfinished = (part: number) =>
		data.unfinished.filter((u) => u.partId === part).map((u) => u.name);

	function add(part: number, files: File[]) {
		queue.add(part, files);
		void stayAwake();
	}

	async function ended() {
		const sent = queue.sent;
		await invalidateAll().catch(() => {});
		adding = false;
		void lock?.release();
		if (sent) said = `Wysyłanie zakończone. ${title}.`;
	}

	// A phone that goes to sleep stops sending, so the screen stays on for as long as it takes
	let lock: WakeLockSentinel | undefined;
	async function stayAwake() {
		lock = await navigator.wakeLock?.request('screen').catch(() => undefined);
	}

	onMount(() => {
		started = true;
		online = navigator.onLine;
	});

	function seen() {
		if (document.visibilityState !== 'visible' || !queue.active) return;
		queue.hurry();
		void stayAwake();
	}

	async function removeAll() {
		removing = true;
		const answer = await fetch(`${here}/photos`, { method: 'DELETE' }).catch(() => null);
		removeFailed = !answer?.ok;
		if (!removeFailed) {
			queue.items = [];
			await invalidateAll();
			said = 'Zdjęcia zostały usunięte.';
			dialog?.close();
		}
		removing = false;
	}
</script>

<svelte:head><title>{title} · {data.place}</title></svelte:head>
<svelte:window
	ononline={() => {
		online = true;
		queue.hurry();
	}}
	onoffline={() => (online = false)}
	onbeforeunload={(e) => queue.active && e.preventDefault()}
/>
<svelte:document onvisibilitychange={seen} />

{#snippet about()}
	<section class="card" aria-labelledby="about">
		<h2 id="about">Co się dzieje ze zdjęciami</h2>
		<ul class="about">
			<li>
				<Icon name="check" />
				{data.demo
					? 'To demo nikomu nie pokazuje zdjęć i nie da się ich stąd pobrać.'
					: 'Widzę je tylko ja, przy przygotowaniu Państwa strony.'}
			</li>
			<li><Icon name="check" /> Miejsce zrobienia zdjęcia (GPS) usuwam zaraz po&nbsp;wysłaniu.</li>
			<li>
				<Icon name="check" />
				{data.demo ? `O ${data.deleted}` : data.deleted} wszystko się kasuje. Można też usunąć je wcześniej.
			</li>
		</ul>
		<a href={resolve('/prywatnosc')}>Więcej o prywatności</a>
	</section>
{/snippet}

{#snippet removeButton()}
	<div>
		<button class="link danger" type="button" onclick={() => dialog?.showModal()}>
			Usuń wszystkie moje zdjęcia
		</button>
	</div>
{/snippet}

{#if queue.waiting && queue.active}
	<div class="notice">
		<div class="container" role="status">
			<Icon name="offline" size={24} />
			<p>
				<strong>{online ? 'Nie ma połączenia z serwerem' : 'Brak internetu'}</strong><br />
				Reszta wyśle się sama, gdy wróci {online ? 'połączenie' : 'zasięg'}. Wysłane zdjęcia są
				bezpieczne.
			</p>
		</div>
	</div>
{:else if data.demo && data.open}
	<div class="notice">
		<p class="container">
			<span>
				<strong>To jest demo.</strong> Najwyżej {data.limits.photos} zdjęć po {data.limits.photoMb} MB,
				kasują się o&nbsp;{data.deleted}.
			</span>
		</p>
	</div>
{/if}

<main id="main" tabindex="-1" class="container stack">
	<p class="hidden" role="status">{said}</p>
	{#if view === 'choose'}
		<div class="intro">
			<p class="place">{data.place}</p>
			<h1>{title}</h1>
			<p class="lead">
				Proszę wybrać zdjęcia z&nbsp;telefonu, po kilka do każdej części. Najlepiej w&nbsp;dzień,
				bez lampy.
			</p>
		</div>
		{#each data.parts as part (part.id)}
			<section class="card" aria-labelledby="part-{part.id}">
				<div>
					<div class="row">
						<h2 id="part-{part.id}">{part.name}</h2>
						{#if part.ready}<span class="count done">wysłane: {part.ready}</span>{/if}
					</div>
					{#if part.hint}<p class="muted">{part.hint}</p>{/if}
				</div>
				{#if unfinished(part.id).length}
					<p class="broken">
						<strong>Nie doszły do końca: {names(unfinished(part.id))}</strong><br />
						Proszę wybrać je jeszcze raz, wyśle się tylko reszta.
					</p>
				{/if}
				<Problems items={queue.refused(part.id)} limits={data.limits} />
				{#if started}
					<PickPhotos part={part.name} onpick={(files) => add(part.id, files)} />
				{:else}
					<span class="btn waiting">Dodaj zdjęcia</span>
				{/if}
			</section>
		{/each}
		<noscript><p class="broken">Do wysyłania zdjęć strona potrzebuje JavaScriptu.</p></noscript>
		{@render about()}
		{#if data.ready || data.unfinished.length}{@render removeButton()}{/if}
		<p class="muted">Link działa do {data.expires}. Można wracać i&nbsp;dodawać kolejne.</p>
	{:else if view === 'sending'}
		<div class="intro">
			<h1 class="progress">{title}</h1>
			<div
				class="bar"
				role="progressbar"
				aria-label="Postęp wysyłania"
				aria-valuemin="0"
				aria-valuemax="100"
				aria-valuenow={queue.percent}
			>
				<svg viewBox="0 0 100 1" preserveAspectRatio="none" aria-hidden="true">
					<rect width={queue.percent} height="1" />
				</svg>
			</div>
			<p class="muted">
				Proszę zostawić tę stronę otwartą. Gdyby się zamknęła, wystarczy wybrać te same zdjęcia
				jeszcze raz: wysłane nie pójdą drugi raz.
			</p>
		</div>
		{#each data.parts as part (part.id)}
			<SendingPart
				id="part-{part.id}"
				name={part.name}
				items={queue.of(part.id)}
				refused={queue.refused(part.id)}
				limits={data.limits}
				onpick={(files) => add(part.id, files)}
			/>
		{/each}
	{:else if view === 'done'}
		<div class="intro">
			<span class="tick"><Icon name="check" size={32} /></span>
			<h1>{title}</h1>
			<p class="lead">
				Można zamknąć tę stronę.
				{data.demo
					? `Zdjęcia skasują się o ${data.deleted}.`
					: 'Odezwę się, gdy strona będzie do obejrzenia.'}
			</p>
		</div>
		{#if refused.length}
			<section class="card" aria-label="Niewysłane pliki">
				<Problems items={refused} limits={data.limits} />
			</section>
		{/if}
		<section class="card" aria-label="Wysłane zdjęcia">
			<ul class="counts">
				{#each data.parts as part (part.id)}
					<li>{part.name} <strong>{part.ready}</strong></li>
				{/each}
			</ul>
		</section>
		<button class="btn" type="button" onclick={() => (adding = true)}>
			<Icon name="plus" /> Dodaj więcej zdjęć
		</button>
		{@render about()}
		{@render removeButton()}
	{:else}
		<div class="intro">
			<p class="place">{data.place}</p>
			<h1>{title}</h1>
			<p class="lead">
				Był ważny do {data.expires}. Proszę o&nbsp;krótką wiadomość, a&nbsp;wyślę nowy.
			</p>
			<a class="btn main" href="mailto:{data.contact}">Napisz: {data.contact}</a>
		</div>
		{#if data.ready}
			<p>
				Mam od Państwa {photos(data.ready)}. Skasuję je {data.deleted}, a&nbsp;można to zrobić już
				teraz.
			</p>
			{@render removeButton()}
		{/if}
	{/if}
</main>

<dialog bind:this={dialog} aria-labelledby="remove" onclose={() => (removeFailed = false)}>
	<h2 id="remove">Usunąć wszystkie zdjęcia?</h2>
	<p>
		Znikną z&nbsp;serwera od razu i&nbsp;nie da się ich odzyskać. Zdjęcia w&nbsp;telefonie zostają.
	</p>
	{#if removeFailed}
		<p role="alert" class="danger">Nie udało się usunąć. Proszę spróbować jeszcze raz.</p>
	{/if}
	<div class="choices">
		<button class="btn" type="button" onclick={() => dialog?.close()}>Zostaw</button>
		<button class="btn remove" type="button" disabled={removing} onclick={removeAll}>
			Usuń zdjęcia
		</button>
	</div>
</dialog>

<style>
	.notice {
		background: var(--notice);
		border-bottom: 1px solid var(--notice-line);
	}
	.notice .container {
		display: flex;
		gap: 12px;
		padding-block: 14px;
	}
	.intro {
		display: flex;
		flex-direction: column;
		gap: 12px;
	}
	.place {
		font-weight: 600;
		color: var(--accent);
	}
	.progress {
		font-size: 1.875rem;
		font-variant-numeric: tabular-nums;
	}
	.bar {
		height: 10px;
		border-radius: 5px;
		overflow: hidden;
		background: var(--tint);
	}
	.bar svg {
		display: block;
		width: 100%;
		height: 100%;
		fill: var(--accent);
	}
	.broken {
		overflow-wrap: anywhere;
	}
	.waiting {
		opacity: 0.6;
	}
	.about {
		display: flex;
		flex-direction: column;
		gap: 10px;
	}
	.about li {
		display: flex;
		gap: 10px;
	}
	.about :global(svg) {
		margin-top: 2px;
		color: var(--accent);
	}
	.tick {
		width: 56px;
		height: 56px;
		border-radius: 50%;
		background: var(--accent);
		color: var(--on-accent);
		display: grid;
		place-items: center;
	}
	.counts {
		margin-block: -6px;
	}
	.counts li {
		display: flex;
		justify-content: space-between;
		gap: 12px;
		padding-block: 10px;
	}
	.counts li + li {
		border-top: 1px solid var(--line);
	}
	dialog {
		width: min(440px, calc(100% - 32px));
		padding: 20px;
		border: 1px solid var(--line);
		border-radius: var(--radius);
		background: var(--card);
		color: inherit;
	}
	dialog[open] {
		display: flex;
		flex-direction: column;
		gap: 14px;
	}
	dialog::backdrop {
		background: rgb(31 42 36 / 0.5);
	}
	.choices {
		display: flex;
		flex-wrap: wrap;
		gap: 10px;
	}
	.choices .btn {
		flex: 1 1 140px;
	}
	.remove {
		border-color: var(--error);
		background: var(--error);
		color: var(--on-accent);
	}
</style>
