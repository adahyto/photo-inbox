<script lang="ts" module>
	// Line icons, 24 × 24
	const PATHS = {
		plus: 'M12 5v14M5 12h14',
		check: 'M5 12.5l4.5 4.5L19 7.5',
		download: 'M12 4v11M7 11l5 5 5-5M5 20h14',
		copy: 'M9 9h11v11H9zM5 15H4V4h11v1',
		offline: 'M2 9a15 15 0 0 1 20 0M5 12.5a10 10 0 0 1 14 0M8.5 16a5 5 0 0 1 7 0M4 3l16 18'
	};
</script>

<script lang="ts">
	/** Only a picture: the words are always beside it */
	let { name, size = 22 }: { name: keyof typeof PATHS; size?: number } = $props();
</script>

<svg viewBox="0 0 24 24" width={size} height={size} aria-hidden="true">
	<path d={PATHS[name]} />
</svg>

<style>
	svg {
		flex: none;
	}
	path {
		fill: none;
		stroke: currentColor;
		stroke-width: 2;
		stroke-linecap: round;
		stroke-linejoin: round;
	}
</style>
