export const GET = ({ url }) =>
	new Response(
		`# Prześlij zdjęcia (photo-inbox)

> Link, przez który klient wysyła zdjęcia z telefonu: bez konta i aplikacji, z wznawianiem po utracie zasięgu.

Serwer sprawdza, czy plik jest zdjęciem (JPEG, PNG, WebP), usuwa GPS i inne metadane bez ponownej kompresji i kasuje
zdjęcia w zapowiedzianym dniu. Kod jest otwarty (MIT), demo nie wymaga konta.

- [Demo](${url.origin}/)
- [Prywatność](${url.origin}/prywatnosc)
- [Kod źródłowy](https://github.com/adahyto/photo-inbox)
`,
		{
			headers: {
				'content-type': 'text/plain; charset=utf-8',
				'cache-control': 'public, max-age=300'
			}
		}
	);
