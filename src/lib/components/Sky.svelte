<script lang="ts">
	import type { Attachment } from 'svelte/attachments';
	import { SkyRenderer } from '#lib/sky/renderer.ts';
	import { IDLE_SCENE, type Scene } from '#lib/sky/scene.ts';

	let { scene, dark, paused }: { scene: Scene; dark: boolean; paused: boolean } = $props();

	/** An empty canvas is black. Until the sky is drawn, the gradient behind it stays visible. */
	let drawn = $state(false);

	/** The browser continues the sky beyond the page in this colour, see app.css. */
	function setEdge(color: string | null) {
		drawn = color !== null;
		document.documentElement.style.setProperty('--sky-edge', color);
	}

	const sky: Attachment<HTMLCanvasElement> = (canvas) => {
		const renderer = SkyRenderer.create(canvas, IDLE_SCENE, setEdge);
		if (!renderer) return;
		// Nested effects update the renderer without creating it again.
		$effect(() => renderer.setPaused(paused));
		$effect(() => renderer.setDark(dark));
		$effect(() => renderer.setScene(scene));
		return () => {
			renderer.destroy();
			setEdge(null);
		};
	};
</script>

<canvas class={{ drawn }} {@attach sky} aria-hidden="true"></canvas>
<div></div>

<style>
	canvas {
		position: absolute;
		inset: 0;
		z-index: -1;
		width: 100%;
		height: 100%;
		opacity: 0;
	}

	.drawn {
		opacity: 1;
	}

	/* Clouds differ from left to right, the colour beyond the page does not. This hides the seam. */
	div {
		position: absolute;
		inset: 0 0 auto;
		z-index: -1;
		height: 72px;
		background: linear-gradient(var(--sky-edge), transparent);
	}

	@media (prefers-reduced-motion: no-preference) {
		.drawn {
			transition: opacity 0.4s;
		}
	}
</style>
