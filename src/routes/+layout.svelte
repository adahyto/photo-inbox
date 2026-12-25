<script lang="ts">
	import '@fontsource-variable/source-sans-3/wght.css';
	import '@fontsource-variable/source-serif-4/wght.css';
	import '../app.css';
	import Header from '$lib/components/Header.svelte';

	let { data, children } = $props();
</script>

<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- an anchor on the same page -->
<a class="skip" href="#main">Przejdź do treści</a>
<Header brand={data.brand} />
{@render children()}
