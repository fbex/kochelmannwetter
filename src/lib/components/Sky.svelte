<script lang="ts">
	import type { Attachment } from 'svelte/attachments';
	import { SkyRenderer } from '#lib/sky/renderer.ts';
	import { IDLE_SCENE, type Scene } from '#lib/sky/scene.ts';

	let { scene, dark, paused }: { scene: Scene; dark: boolean; paused: boolean } = $props();

	const sky: Attachment<HTMLCanvasElement> = (canvas) => {
		const renderer = SkyRenderer.create(canvas, IDLE_SCENE);
		if (!renderer) {
			canvas.hidden = true;
			return;
		}
		// Nested effects update the renderer without creating it again.
		$effect(() => renderer.setPaused(paused));
		$effect(() => renderer.setDark(dark));
		$effect(() => renderer.setScene(scene));
		return () => renderer.destroy();
	};
</script>

<canvas {@attach sky} aria-hidden="true"></canvas>

<style>
	canvas {
		position: absolute;
		inset: 0;
		z-index: -1;
		width: 100%;
		height: 100%;
	}
</style>
