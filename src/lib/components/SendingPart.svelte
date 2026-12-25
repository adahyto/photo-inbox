<script lang="ts">
	import type { Limits } from '#lib/problems.ts';
	import type { Item } from '#lib/queue.svelte.ts';
	import PickPhotos from './PickPhotos.svelte';
	import Problems from './Problems.svelte';
	import Thumbs from './Thumbs.svelte';

	let {
		id,
		name,
		items,
		refused,
		limits,
		onpick
	}: {
		id: string;
		name: string;
		items: Item[];
		refused: Item[];
		limits: Limits;
		onpick: (files: File[]) => void;
	} = $props();

	const sent = $derived(items.filter((i) => i.state === 'sent').length);
	const done = $derived(sent === items.length);
</script>

<section class="card" aria-labelledby={id}>
	<div class="row">
		<h2 {id}>{name}</h2>
		{#if items.length}
			<span class={['count', { done }]}>
				{done ? `wysłane: ${sent}` : sent ? `${sent} z ${items.length}` : 'czeka'}
			</span>
		{/if}
	</div>
	{#if items.length}<Thumbs {items} />{/if}
	<Problems items={refused} {limits} />
	<PickPhotos small part={name} {onpick} />
</section>
