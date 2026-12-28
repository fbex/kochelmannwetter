<script lang="ts">
	import type { Attachment } from 'svelte/attachments';
	import { SkyRenderer, type Coarse } from '#lib/sky/renderer.ts';
	import { IDLE_SCENE, type Scene } from '#lib/sky/scene.ts';

	/** `index` counts the strips from the top. */
	let {
		scene,
		index,
		dark,
		paused,
		coarse
	}: { scene: Scene; index: number; dark: boolean; paused: boolean; coarse?: Coarse } = $props();

	const sky: Attachment<HTMLCanvasElement> = (canvas) => {
		// The browser continues the highest strip beyond the page, see app.css.
		const style = document.documentElement.style;
		const edgeBefore = style.getPropertyValue('--sky-edge');
		const setEdge = (color: string | null) => {
			if (color) style.setProperty('--sky-edge', color);
		};
		const renderer = SkyRenderer.createStrip(
			canvas,
			IDLE_SCENE,
			index,
			index === 0 ? setEdge : undefined,
			coarse
		);
		if (!renderer) return;
		// Nested effects update the renderer without creating it again.
		$effect(() => renderer.setPaused(paused));
		$effect(() => renderer.setDark(dark));
		$effect(() => renderer.setScene(scene));
		return () => {
			renderer.destroy();
			if (index === 0) setEdge(edgeBefore);
		};
	};
</script>

<canvas class={{ coarse }} {@attach sky} aria-hidden="true"></canvas>

<style>
	/* Transparent until the sky is drawn. */
	canvas {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
	}

	.coarse {
		image-rendering: pixelated;
	}
</style>
