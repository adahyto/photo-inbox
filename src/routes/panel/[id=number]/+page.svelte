<script lang="ts">
	import { resolve } from '$app/paths';
	import Icon from '#lib/components/Icon.svelte';
	import LinkList from '#lib/components/LinkList.svelte';
	import PartPhotos from '#lib/components/PartPhotos.svelte';
	import { photos } from '#lib/words.ts';

	let { data } = $props();

	let dialog = $state<HTMLDialogElement>();
	let copied = $state('');

	async function copy() {
		copied = await navigator.clipboard.writeText(data.address).then(
			() => 'Skopiowano',
			() => 'Nie udało się skopiować, zaznacz link ręcznie.'
		);
		setTimeout(() => (copied = ''), 4000);
	}
</script>

<svelte:head><title>{data.place} · Zdjęcia od klientów</title></svelte:head>

<main id="main" tabindex="-1" class="wide">
	<LinkList links={data.links} current={data.id} />
	<div class="link-view">
		<div class="top">
			<div>
				<h1>{data.place}</h1>
				<p class="muted">
					{#if data.ready}
						{photos(data.ready)}, {data.mb} MB. Ostatnie {data.last}.
					{:else}
						Nie ma jeszcze zdjęć.
					{/if}
					{#if data.unfinished}W drodze: {data.unfinished}.{/if}
				</p>
			</div>
			{#if data.ready}
				<a
					class="btn main"
					href={resolve('/panel/[id=number]/zip', { id: String(data.id) })}
					data-sveltekit-reload
				>
					<Icon name="download" /> Pobierz ZIP
				</a>
			{/if}
		</div>
		<section class="card" aria-label="Link dla klienta">
			<div class="line">
				<p class="address"><strong>Link dla klienta</strong><br />{data.address}</p>
				<button class="btn" type="button" onclick={copy}><Icon name="copy" /> Kopiuj</button>
			</div>
			<p role="status" class="copied">{copied}</p>
			<div class="line dates">
				<p>
					{data.open ? `Działa do ${data.expires}.` : `Wygasł ${data.expires}.`} Zdjęcia kasują się {data.deleted}.
				</p>
				<div class="line">
					<form method="POST" action="?/extend">
						<button class="link">Przedłuż o 14 dni</button>
					</form>
					<button class="link danger" type="button" onclick={() => dialog?.showModal()}>
						Usuń teraz
					</button>
				</div>
			</div>
		</section>
		{#each data.parts as part (part.id)}
			<PartPhotos link={data.id} {part} />
		{/each}
	</div>
</main>

<dialog bind:this={dialog} aria-labelledby="remove">
	<h2 id="remove">Usunąć link i&nbsp;zdjęcia?</h2>
	<p>
		{data.place}: link przestanie działać, a&nbsp;zdjęcia znikną z&nbsp;serwera ({photos(
			data.ready
		)}). Nie ma ich w&nbsp;kopii zapasowej.
	</p>
	<form method="POST" action="?/remove" class="choices">
		<button class="btn" type="button" onclick={() => dialog?.close()}>Zostaw</button>
		<button class="btn remove">Usuń link i zdjęcia</button>
	</form>
</dialog>

<style>
	main {
		display: flex;
		flex-wrap: wrap;
		align-items: flex-start;
		gap: 28px;
		padding-block: 28px 40px;
	}
	.link-view {
		flex: 999 1 560px;
		min-width: 0;
		display: flex;
		flex-direction: column;
		gap: 18px;
	}
	h1 {
		overflow-wrap: anywhere;
	}
	.top {
		display: flex;
		flex-wrap: wrap;
		align-items: flex-end;
		justify-content: space-between;
		gap: 14px;
	}
	.top > div {
		min-width: 0;
		display: flex;
		flex-direction: column;
		gap: 4px;
	}
	.line {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: 4px 20px;
	}
	.address {
		min-width: 0;
		overflow-wrap: anywhere;
	}
	.copied {
		font-weight: 600;
		color: var(--accent);
	}
	.copied:empty {
		display: none;
	}
	.dates {
		padding-top: 10px;
		border-top: 1px solid var(--line);
	}
</style>
