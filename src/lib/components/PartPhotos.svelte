<script lang="ts">
	import { resolve } from '$app/paths';

	let {
		link,
		part
	}: {
		link: number;
		part: { id: number; name: string; photos: { id: string; name: string }[] };
	} = $props();

	const FEW = 6;
	let all = $state(false);
	const shown = $derived(
		all || part.photos.length <= FEW ? part.photos : part.photos.slice(0, FEW - 1)
	);
	const rest = $derived(part.photos.length - shown.length);
	const address = (photo: string) =>
		resolve('/panel/[id=number]/zdjecie/[photo]', { id: String(link), photo });
</script>

<section aria-labelledby="part-{part.id}">
	<h2 id="part-{part.id}">{part.name} <span>{part.photos.length}</span></h2>
	{#if part.photos.length}
		<ul>
			{#each shown as photo (photo.id)}
				<li>
					<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- resolved above -->
					<a href={address(photo.id)} target="_blank" rel="external">
						<img
							src="{address(photo.id)}?maly"
							alt={photo.name}
							loading="lazy"
							width="240"
							height="180"
						/>
						<span class="hidden">, otwiera się w nowej karcie</span>
					</a>
				</li>
			{/each}
			{#if rest}
				<li>
					<button
						type="button"
						onclick={() => (all = true)}
						aria-label="+{rest}, pokaż wszystkie: {part.name}"
					>
						+{rest}
					</button>
				</li>
			{/if}
		</ul>
	{:else}
		<p class="muted">Jeszcze nic.</p>
	{/if}
</section>

<style>
	section {
		display: flex;
		flex-direction: column;
		gap: 10px;
	}
	h2 span {
		margin-left: 6px;
		font: 400 1.0625rem/1.2 var(--f-text);
		color: var(--muted);
	}
	ul {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(96px, 1fr));
		gap: 8px;
	}
	@media (min-width: 720px) {
		ul {
			grid-template-columns: repeat(6, minmax(0, 1fr));
		}
	}
	a,
	button {
		display: block;
		width: 100%;
		aspect-ratio: 4 / 3;
		border-radius: var(--radius);
		overflow: hidden;
		background: var(--tint);
	}
	img {
		display: block;
		width: 100%;
		height: 100%;
		object-fit: cover;
	}
	button {
		border: 0;
		color: var(--accent);
		font: 600 1.0625rem/1 var(--f-text);
		cursor: pointer;
	}
</style>
