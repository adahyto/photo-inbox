<script lang="ts">
	import '@fontsource-variable/source-sans-3/wght.css';
	import '@fontsource-variable/source-serif-4/wght.css';
	import '../app.css';
	import { page } from '$app/state';
	import Header from '$lib/components/Header.svelte';

	let { data, children } = $props();
</script>

<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- an anchor on the same page -->
<a class="skip" href="#main">Przejdź do treści</a>
{#if !page.route.id?.startsWith('/panel')}<Header brand={data.brand} />{/if}
{@render children()}
