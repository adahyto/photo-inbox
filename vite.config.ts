import { sveltekit } from '@sveltejs/kit/vite';
import { defineConfig } from 'vite';

export default defineConfig({
	plugins: [sveltekit()],
	// Fonts stay files: as data: URIs in the CSS the CSP (font-src 'self') would block them
	build: { assetsInlineLimit: (file) => (/\.woff2?$/.test(file) ? false : undefined) }
});
