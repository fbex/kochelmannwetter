<script lang="ts" module>
	const PATHS = {
		search: 'M17.5 11a6.5 6.5 0 1 1-13 0 6.5 6.5 0 0 1 13 0zM16 16l4.5 4.5',
		pause: 'M9 6v12M15 6v12',
		play: 'M8 5.5v13l10-6.5z',
		star: 'M12 4l2.5 5.1 5.6.8-4 4 .9 5.6-5-2.6-5 2.6.9-5.6-4-4 5.6-.8z',
		warning: 'M12 4L2.8 19.5h18.4zM12 10v4.5M12 17h.01',
		location: 'M20 4L4 10.5l7 2.5 2.5 7z',
		theme: 'M20 12a8 8 0 1 1-16 0 8 8 0 0 1 16 0zM12 4v16',
		overview:
			'M6.5 4.5h11A2.5 2.5 0 0 1 20 7v10a2.5 2.5 0 0 1-2.5 2.5h-11A2.5 2.5 0 0 1 4 17V7a2.5 2.5 0 0 1 2.5-2.5zM4 11c4.5-3.5 6.5 2 16-1.5M4 15.800c5-2.5 9 1.800 16-.8',
		close: 'M6 6l12 12M18 6L6 18',
		share: 'M12 14.5V4M8.5 7.5L12 4l3.5 3.5M7.5 11H6v9h12v-9h-1.5',
		check: 'M5 12.5l4.5 4.5L19 7.5',
		plus: 'M12 5v14M5 12h14',
		minus: 'M5 12h14',
		radar: 'M12 12l5.7-5.7M20 12a8 8 0 1 1-8-8M15.5 12A3.5 3.5 0 1 1 12 8.5'
	};
	export type IconName = keyof typeof PATHS;
</script>

<script lang="ts">
	let { name, filled = false }: { name: IconName; filled?: boolean } = $props();
</script>

<svg viewBox="0 0 24 24" aria-hidden="true">
	<path d={PATHS[name]} fill={filled ? 'currentColor' : 'none'} />
	{#if name === 'theme'}<path d="M12 4a8 8 0 0 1 0 16z" fill="currentColor" />{/if}
</svg>

<style>
	svg {
		flex: none;
		width: 22px;
		height: 22px;
		stroke: currentColor;
		stroke-width: 1.7;
		stroke-linecap: round;
		stroke-linejoin: round;
	}
</style>
