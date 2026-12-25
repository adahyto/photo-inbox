export const GET = ({ url }) => {
	const pages = ['/', '/prywatnosc'].map((p) => `<url><loc>${url.origin}${p}</loc></url>`).join('');
	return new Response(
		`<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${pages}</urlset>`,
		{ headers: { 'content-type': 'application/xml', 'cache-control': 'public, max-age=300' } }
	);
};
