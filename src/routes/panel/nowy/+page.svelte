<script lang="ts">
	import { DAYS } from '#lib/new-link.ts';

	let { form } = $props();

	const USUAL = `Dom i otoczenie: dom z zewnątrz, ogród, parking
Pokój 1: cały pokój od drzwi, łóżko, okno
Pokój 2: cały pokój od drzwi, łóżko, okno
Łazienka: prysznic, umywalka`;
</script>

<svelte:head><title>Nowy link · Zdjęcia od klientów</title></svelte:head>

<main id="main" tabindex="-1" class="container stack">
	<h1>Nowy link</h1>
	<form method="POST">
		<div class="field">
			<label for="place">Nazwa obiektu</label>
			<input
				id="place"
				name="place"
				value={form?.typed.place ?? ''}
				autocomplete="off"
				aria-describedby={form?.place ? 'place-problem' : undefined}
				aria-invalid={form?.place ? 'true' : undefined}
			/>
			{#if form?.place}<p id="place-problem" class="danger" role="alert">{form.place}</p>{/if}
		</div>
		<div class="field">
			<label for="parts">Co sfotografować</label>
			<textarea
				id="parts"
				name="parts"
				rows="7"
				aria-describedby="{form?.parts ? 'parts-problem ' : ''}parts-help"
				aria-invalid={form?.parts ? 'true' : undefined}>{form?.typed.parts ?? USUAL}</textarea
			>
			{#if form?.parts}<p id="parts-problem" class="danger" role="alert">{form.parts}</p>{/if}
			<p id="parts-help" class="help">
				Każda linia to osobna część na stronie i&nbsp;osobny katalog w&nbsp;pliku ZIP. Po dwukropku
				podpowiedź dla klienta.
			</p>
		</div>
		<fieldset>
			<legend>Link działa przez</legend>
			<div class="days">
				{#each DAYS as days (days)}
					<label>
						<input
							type="radio"
							name="days"
							value={days}
							checked={Number(form?.typed.days ?? 14) === days}
						/>
						{days} dni
					</label>
				{/each}
			</div>
			<p class="help">Zdjęcia kasują się 30 dni po wygaśnięciu linku.</p>
		</fieldset>
		<button class="btn main">Utwórz link</button>
	</form>
</main>

<style>
	form,
	.field,
	fieldset {
		display: flex;
		flex-direction: column;
	}
	form {
		gap: 18px;
	}
	.field,
	fieldset {
		gap: 6px;
	}
	.field label,
	legend {
		font-weight: 600;
	}
	fieldset {
		margin: 0;
		padding: 0;
		border: 0;
		min-width: 0;
	}
	legend {
		padding: 0;
		margin-bottom: 6px;
	}
	.field input,
	textarea {
		width: 100%;
		min-height: 48px;
		padding: 11px 12px;
		border: 1px solid var(--field);
		border-radius: var(--radius);
		background: #fff;
		color: inherit;
		font: inherit;
	}
	textarea {
		resize: vertical;
	}
	[aria-invalid] {
		border-color: var(--error);
	}
	.help {
		font-size: 1rem;
		color: var(--muted);
	}
	.days {
		display: grid;
		grid-template-columns: repeat(3, minmax(0, 1fr));
		gap: 8px;
	}
	.days label {
		display: flex;
		align-items: center;
		justify-content: center;
		gap: 8px;
		min-height: 48px;
		border: 1px solid var(--field);
		border-radius: var(--radius);
		background: #fff;
	}
	.days label:has(:checked) {
		border-color: var(--accent);
		box-shadow: inset 0 0 0 1px var(--accent);
		background: var(--tint);
		font-weight: 600;
	}
	.days input {
		margin: 0;
		accent-color: var(--accent);
	}
</style>
