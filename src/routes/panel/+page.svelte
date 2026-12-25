<script lang="ts">
	import LinkList from '$lib/components/LinkList.svelte';
</script>

<svelte:head><title>Zdjęcia od klientów</title></svelte:head>

<main id="main" tabindex="-1" class="container stack">
	<h1>Nie ma jeszcze żadnego linku</h1>
	<p class="lead">Utwórz pierwszy i wyślij go klientowi. Zdjęcia pojawią się tutaj.</p>
	<LinkList links={[]} />
</main>
