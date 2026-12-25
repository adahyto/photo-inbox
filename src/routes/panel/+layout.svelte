<script lang="ts">
	import { resolve } from '$app/paths';

	let { children } = $props();
</script>

<header>
	<div class="wide">
		<a class="home" href={resolve('/panel')}>Zdjęcia od klientów</a>
		<!-- Answered by Cloudflare Access, not by this app -->
		<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -->
		<a class="out" href="/cdn-cgi/access/logout" rel="external">Wyloguj</a>
	</div>
</header>
{@render children()}

<style>
	header {
		background: var(--card);
		border-bottom: 1px solid var(--line);
	}
	div {
		min-height: 60px;
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: 0 16px;
	}
	a {
		display: inline-flex;
		align-items: center;
		min-height: 44px;
	}
	.home {
		font: 600 1.25rem/1.2 var(--f-head);
		color: inherit;
		text-decoration: none;
	}
</style>
