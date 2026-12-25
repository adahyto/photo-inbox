<script lang="ts">
	import Icon from './Icon.svelte';

	let {
		part,
		small = false,
		onpick
	}: { part: string; small?: boolean; onpick: (files: File[]) => void } = $props();

	function pick(event: Event & { currentTarget: HTMLInputElement }) {
		const files = [...(event.currentTarget.files ?? [])];
		// So that the same photos can be chosen again
		event.currentTarget.value = '';
		if (files.length) onpick(files);
	}
</script>

<!-- HEIC is left out on purpose: Safari then gives JPEG copies of an iPhone's photos -->
<label class={small ? 'link' : 'btn'}>
	{#if !small}<Icon name="plus" />{/if}
	Dodaj zdjęcia<span class="hidden">: {part}</span>
	<input
		class="hidden"
		type="file"
		multiple
		accept="image/jpeg,image/png,image/webp"
		onchange={pick}
	/>
</label>

<style>
	label {
		position: relative;
	}
	.link {
		display: inline-flex;
		align-items: center;
		align-self: flex-start;
		margin-block: -6px -10px;
	}
	label:has(:focus-visible) {
		outline: 3px solid var(--focus);
		outline-offset: 2px;
	}
</style>
