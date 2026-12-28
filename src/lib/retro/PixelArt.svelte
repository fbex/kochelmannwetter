<script lang="ts">
	import type { Attachment } from 'svelte/attachments';
	import type { Sprite } from './sprites.ts';

	/** A drawing on a grid of pixels, enlarged without blurring. Without a label, it is decoration. */
	let {
		sprite,
		scale = 2,
		label,
		frame = 0
	}: { sprite: Sprite; scale?: number; label?: string; frame?: number } = $props();

	const paint: Attachment<HTMLCanvasElement> = (canvas) => {
		const context = canvas.getContext('2d');
		if (!context) return;
		$effect(() => {
			// A new size also clears the canvas.
			canvas.width = sprite.width;
			canvas.height = sprite.height;
			sprite.draw(context, frame);
		});
	};
</script>

<canvas
	style:width="{sprite.width * scale}px"
	style:height="{sprite.height * scale}px"
	role={label ? 'img' : undefined}
	aria-label={label}
	aria-hidden={label ? undefined : 'true'}
	{@attach paint}
></canvas>

<style>
	canvas {
		flex: none;
		image-rendering: pixelated;
	}
</style>
