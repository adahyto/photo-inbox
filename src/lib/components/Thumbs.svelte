<script lang="ts">
	import type { Item } from '#lib/queue.svelte.ts';
	import Icon from './Icon.svelte';

	/** The first photos of a part, drawn small from the files on this phone; the server never gives them back */
	let { items }: { items: Item[] } = $props();
	const shown = $derived(items.length <= 4 ? items : items.slice(0, 3));

	const draw = (file: File) => (canvas: HTMLCanvasElement) => {
		createImageBitmap(file, { resizeWidth: 240, resizeQuality: 'medium' }).then(
			(picture) => {
				const scale = Math.max(canvas.width / picture.width, canvas.height / picture.height);
				const [w, h] = [picture.width * scale, picture.height * scale];
				canvas
					.getContext('2d')
					?.drawImage(picture, (canvas.width - w) / 2, (canvas.height - h) / 2, w, h);
				picture.close();
			},
			() => {} // the tile stays plain
		);
	};
</script>

<div class="grid" aria-hidden="true">
	{#each shown as item (item.id)}
		<div class={['tile', { sent: item.state === 'sent' }]}>
			<canvas width="200" height="150" {@attach draw(item.file)}></canvas>
			{#if item.state === 'sent'}<span class="done"><Icon name="check" size={15} /></span>{/if}
		</div>
	{/each}
	{#if items.length > shown.length}
		<div class="tile rest">+{items.length - shown.length}</div>
	{/if}
</div>

<style>
	.grid {
		display: grid;
		grid-template-columns: repeat(4, minmax(0, 1fr));
		gap: 8px;
	}
	.tile {
		position: relative;
		aspect-ratio: 4 / 3;
		border-radius: var(--radius);
		overflow: hidden;
		background: var(--tint);
	}
	canvas {
		display: block;
		width: 100%;
		height: 100%;
		opacity: 0.38;
	}
	.sent canvas {
		opacity: 1;
	}
	.done {
		position: absolute;
		right: 4px;
		bottom: 4px;
		width: 22px;
		height: 22px;
		border-radius: 50%;
		background: var(--accent);
		color: var(--on-accent);
		display: grid;
		place-items: center;
	}
	.rest {
		display: grid;
		place-items: center;
		color: var(--accent);
		font-weight: 600;
	}
</style>
