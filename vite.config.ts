import adapter from '@sveltejs/adapter-node';
import { sveltekit } from '@sveltejs/kit/vite';
import { vitePreprocess } from '@sveltejs/vite-plugin-svelte';
import { defineConfig } from 'vite';

export default defineConfig({
	plugins: [
		sveltekit({
			preprocess: vitePreprocess(),
			adapter: adapter(),
			// Everything comes from this site alone; the only inline script is SvelteKit's own start-up (nonce). Style
			// attributes are allowed for SvelteKit's own announcer of page changes.
			csp: {
				mode: 'nonce',
				directives: {
					'default-src': ['none'],
					'script-src': ['self'],
					'style-src': ['self'],
					'style-src-attr': ['unsafe-inline'],
					'img-src': ['self'],
					'font-src': ['self'],
					'connect-src': ['self'],
					'base-uri': ['none'],
					'form-action': ['self'],
					'frame-ancestors': ['none']
				}
			}
		})
	],
	// Fonts stay files: as data: URIs in the CSS the CSP (font-src 'self') would block them
	build: { assetsInlineLimit: (file) => (/\.woff2?$/.test(file) ? false : undefined) }
});
