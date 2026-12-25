<script lang="ts">
	import { resolve } from '$app/paths';
	import Icon from './Icon.svelte';

	let {
		links,
		current
	}: {
		links: { id: number; place: string; state: string; until: string }[];
		current?: number;
	} = $props();
</script>

<nav aria-label="Linki">
	<a class="btn" href={resolve('/panel/nowy')}><Icon name="plus" /> Nowy link</a>
	{#if links.length}
		<ul>
			{#each links as link (link.id)}
				<li>
					<a
						class="one"
						href={resolve('/panel/[id=number]', { id: String(link.id) })}
						aria-current={link.id === current ? 'page' : undefined}
					>
						<strong>{link.place}</strong><br />
						<span>{link.state}<br />{link.until}</span>
					</a>
				</li>
			{/each}
		</ul>
	{/if}
</nav>

<style>
	nav {
		flex: 1 1 280px;
		display: flex;
		flex-direction: column;
		gap: 14px;
	}
	ul {
		background: var(--card);
		border: 1px solid var(--line);
		border-radius: var(--radius);
	}
	li + li {
		border-top: 1px solid var(--line);
	}
	.one {
		display: block;
		padding: 12px 14px;
		color: inherit;
		text-decoration: none;
		overflow-wrap: anywhere;
	}
	.one:hover strong {
		text-decoration: underline;
	}
	.one span {
		font-size: 1rem;
		color: var(--muted);
	}
	.one[aria-current] {
		background: var(--tint);
	}
	.one[aria-current] span {
		color: inherit;
	}
</style>
