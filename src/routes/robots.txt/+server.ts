/** Robots may read the pages of links and find "noindex" there: kept out here, an address could still be listed */
export const GET = ({ url }) =>
	new Response(`User-agent: *\nAllow: /\n\nSitemap: ${url.origin}/sitemap.xml\n`, {
		headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'public, max-age=300' }
	});
