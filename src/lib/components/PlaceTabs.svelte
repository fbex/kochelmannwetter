<script lang="ts">
	import type { Attachment } from 'svelte/attachments';
	import type { Place } from '#lib/weather/types.ts';

	let {
		places,
		selected,
		onselect
	}: { places: Place[]; selected: Place | null; onselect: (place: Place) => void } = $props();

	const scrollIntoView: Attachment<HTMLElement> = (button) => {
		button.scrollIntoView({ block: 'nearest', inline: 'center' });
	};
</script>

<div class="places" role="group" aria-label="Orte">
	{#each places as place (place.id)}
		<button
			aria-pressed={place.id === selected?.id}
			onclick={() => onselect(place)}
			{@attach place.id === selected?.id && scrollIntoView}
		>
			{place.name}
		</button>
	{/each}
</div>

<style>
	.places {
		display: flex;
		flex: 1;
		gap: 22px;
		padding-right: 32px;
		overflow-x: auto;
		scrollbar-width: none;
		mask: linear-gradient(90deg, #000 calc(100% - 32px), #0000);
	}

	button {
		flex: none;
		min-height: 44px;
		color: #ffffffd0;
		font-weight: 500;
		white-space: nowrap;
	}

	button:focus-visible {
		outline-offset: -3px;
	}

	button[aria-pressed='true'] {
		color: #fff;
		font-weight: 700;
	}

	button[aria-pressed='true']::after {
		content: '';
		display: block;
		height: 2px;
		border-radius: 2px;
		background: #fff;
	}
</style>
