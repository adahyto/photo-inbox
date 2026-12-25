<script lang="ts">
	import { page } from '$app/state';

	const missing = $derived(page.status === 404);
	const title = $derived(missing ? 'Nie ma takiej strony' : 'Coś się zepsuło');
</script>

<svelte:head><title>{title}</title></svelte:head>

<main id="main" tabindex="-1" class="container stack">
	<h1>{title}</h1>
	<p class="lead">
		{missing
			? 'Link jest niepełny albo został już usunięty razem ze zdjęciami.'
			: 'Proszę spróbować jeszcze raz za chwilę.'}
	</p>
</main>
