<script lang="ts">
	let { brand }: { brand: string } = $props();
</script>

<header><div class="container">{brand}</div></header>

<style>
	header {
		background: var(--card);
		border-bottom: 1px solid var(--line);
	}
	div {
		min-height: 60px;
		display: flex;
		align-items: center;
		font: 600 1.25rem/1.2 var(--f-head);
	}
</style>
