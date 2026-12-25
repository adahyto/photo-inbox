<script lang="ts">
	import { describe, type Limits, type Problem } from '#lib/problems.ts';
	import type { Item } from '#lib/queue.svelte.ts';
	import { names } from '#lib/words.ts';

	let { items, limits }: { items: Item[]; limits: Limits } = $props();

	const groups = $derived.by(() => {
		const problems = [...new Set(items.map((i) => i.problem as Problem))];
		return problems.map((problem) => ({
			...describe(problem, limits),
			files: names(items.filter((i) => i.problem === problem).map((i) => i.file.name))
		}));
	});
</script>

<div role="alert">
	{#each groups as { files, what, help } (what)}
		<p><strong class="danger">{files}: {what}</strong><br />Nie wysłano. {help}</p>
	{/each}
</div>

<style>
	div {
		display: flex;
		flex-direction: column;
		gap: 8px;
		overflow-wrap: anywhere;
	}
	div:empty {
		display: none;
	}
</style>
