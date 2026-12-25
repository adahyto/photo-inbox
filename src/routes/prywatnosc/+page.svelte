<script lang="ts">
	import { page } from '$app/state';

	let { data } = $props();
</script>

<svelte:head>
	<title>Prywatność: co się dzieje z wysłanymi zdjęciami</title>
	<meta
		name="description"
		content="Kto widzi zdjęcia wysłane przez link, co z nich znika, kiedy się kasują i jak usunąć je samemu."
	/>
	<link rel="canonical" href="{page.url.origin}/prywatnosc" />
</svelte:head>

<main id="main" tabindex="-1" class="container stack">
	<h1>Prywatność</h1>
	<p class="muted">Ostatnia aktualizacja: 25 grudnia 2026</p>

	<h2>Kto odpowiada za dane</h2>
	<p>
		Administratorem danych jest {data.operator}. W&nbsp;sprawach danych proszę pisać na adres
		<a href="mailto:{data.contact}">{data.contact}</a>.
	</p>

	<h2>Zdjęcia wysłane przez link</h2>
	<p>
		Zapisuję zdjęcia, ich nazwy z&nbsp;telefonu, rozmiar i&nbsp;czas wysłania oraz nazwę obiektu,
		dla którego powstał link. Służą tylko do przygotowania zamówionej strony, czyli do działań przed
		zawarciem umowy lub do jej wykonania (art.&nbsp;6 ust.&nbsp;1 lit.&nbsp;b RODO). Widzę je tylko
		ja. Do kogoś innego trafią dopiero te, które wspólnie wybierzemy na stronę.
	</p>
	<p>Proszę nie wysyłać zdjęć, na których można rozpoznać gości lub inne osoby bez ich zgody.</p>

	<h2>Co znika ze zdjęcia</h2>
	<p>
		Zaraz po odebraniu całego zdjęcia program usuwa z&nbsp;niego miejsce zrobienia (GPS), datę,
		model telefonu i&nbsp;inne dopiski. Zostaje sam obraz, jego kolory i&nbsp;informacja, jak był
		trzymany telefon.
	</p>

	<h2>Jak długo</h2>
	<p>
		Dzień skasowania zdjęć jest podany na stronie z&nbsp;linkiem. Wtedy program usuwa zdjęcia, link
		i&nbsp;zapisane przy nim dane. Gdy przedłużam link, przesuwa się też dzień skasowania; aktualny
		jest zawsze na tej samej stronie. Do tego dnia można też usunąć zdjęcia samemu, przyciskiem na
		tej samej stronie, także po wygaśnięciu linku. Zdjęcie, które nie doszło do końca, znika po {data.partialHours}
		godzinach. Zdjęć nie ma w&nbsp;kopiach zapasowych.
	</p>

	<h2>Demo</h2>
	<p>
		Zdjęcia wysłane w&nbsp;demo kasują się {data.demoMinutes} minut po jego otwarciu. Strona nie pokazuje
		ich nikomu i&nbsp;nie pozwala ich pobrać. Żeby jedna osoba nie otworzyła setek takich prób, adres
		IP zostaje na godzinę w&nbsp;pamięci programu; nie jest nigdzie zapisywany.
	</p>

	<h2>Link</h2>
	<p>
		Link zawiera losowy klucz. Kto go zna, może dodać zdjęcia, zobaczyć ich liczbę i&nbsp;usunąć
		wszystkie, ale nie może ich obejrzeć ani pobrać. Proszę nie przekazywać go innym.
	</p>

	<h2>Ciasteczka, statystyki i&nbsp;logi</h2>
	<p>
		Strona nie zapisuje ciasteczek osobom, które wysyłają zdjęcia, nie liczy odwiedzin i&nbsp;nie
		wczytuje niczego z&nbsp;innych serwerów. Ciasteczko logowania dostaje tylko właściciel, przy
		wejściu do swojego widoku zdjęć. Serwer nie prowadzi dziennika odwiedzin. Gdy wystąpi błąd
		techniczny, w&nbsp;dzienniku błędów może się znaleźć adres IP i&nbsp;adres strony; służy to
		działaniu i&nbsp;bezpieczeństwu strony (art.&nbsp;6 ust.&nbsp;1 lit.&nbsp;f RODO).
	</p>

	<h2>Gdzie są zdjęcia</h2>
	<p>
		Na serwerze w&nbsp;centrum danych OVHcloud we Francji. Ruch do strony, w&nbsp;tym wysyłane
		zdjęcia, przechodzi przez sieć Cloudflare, która chroni ją przed atakami i&nbsp;przetwarza przy
		tym adres IP. Firma ma siedzibę w&nbsp;USA i&nbsp;przekazuje dane na podstawie ram ochrony
		danych UE–USA.
		<a href="https://www.cloudflare.com/privacypolicy/">Polityka prywatności Cloudflare</a>.
	</p>

	<h2>Państwa prawa</h2>
	<p>
		Mają Państwo prawo do dostępu do danych, ich sprostowania, usunięcia, ograniczenia przetwarzania
		i&nbsp;przeniesienia oraz do sprzeciwu. Skargę można złożyć do Prezesa Urzędu Ochrony Danych
		Osobowych (<a href="https://uodo.gov.pl">uodo.gov.pl</a>).
	</p>
</main>

<style>
	h2 {
		margin-block: 10px -8px;
	}
</style>
