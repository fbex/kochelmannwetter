<script lang="ts">
	import { describePlace, ERROR_MESSAGES } from '#lib/format/describe.ts';
	import { locate } from '#lib/state/location.ts';
	import { searchPlaces, WeatherError, type Place } from '#lib/weather/index.ts';
	import Dialog from './Dialog.svelte';
	import Icon from './Icon.svelte';

	let { onselect, onclose }: { onselect: (place: Place) => void; onclose: () => void } = $props();

	const TYPING_PAUSE = 250;

	let query = $state('');
	let results = $state.raw<Place[]>([]);
	let message = $state('');
	let locating = $state(false);

	/** Waits for a pause in typing. The cleanup cancels requests that are out of date. */
	$effect(() => {
		const name = query.trim();
		if (name.length < 2) {
			results = [];
			message = '';
			return;
		}
		const controller = new AbortController();
		const timer = setTimeout(() => void search(name, controller.signal), TYPING_PAUSE);
		return () => {
			clearTimeout(timer);
			controller.abort();
		};
	});

	async function search(name: string, signal: AbortSignal) {
		try {
			const places = await searchPlaces(name, { signal });
			if (signal.aborted) return;
			results = places;
			message = places.length === 0 ? 'Kein Ort gefunden.' : '';
		} catch (error) {
			if (signal.aborted) return;
			results = [];
			message = ERROR_MESSAGES[error instanceof WeatherError ? error.reason : 'service'];
		}
	}

	async function useLocation() {
		locating = true;
		const result = await locate();
		locating = false;
		if (typeof result === 'object') {
			onselect(result);
		} else {
			message =
				result === 'denied'
					? 'Der Standort ist im Browser nicht freigegeben. Du kannst stattdessen einen Ort suchen.'
					: 'Der Standort lässt sich gerade nicht bestimmen. Du kannst stattdessen einen Ort suchen.';
		}
	}
</script>

<Dialog label="Ort suchen" {onclose}>
	<form
		onsubmit={(event) => {
			event.preventDefault();
			if (results.length > 0) onselect(results[0]);
		}}
	>
		<label for="place-query">Ort oder Postleitzahl</label>
		<div class="field">
			<!-- svelte-ignore a11y_autofocus (the dialog was opened to type here) -->
			<input
				id="place-query"
				type="search"
				autocomplete="off"
				placeholder="Zum Beispiel Kochel am See"
				autofocus
				bind:value={query}
			/>
			<button type="button" onclick={onclose}>Schließen</button>
		</div>
	</form>
	<button class="location" onclick={useLocation} disabled={locating}>
		<Icon name="location" />
		{locating ? 'Standort wird bestimmt …' : 'Meinen Standort verwenden'}
	</button>
	<ul>
		{#each results as place (place.id)}
			<li>
				<button class="result" onclick={() => onselect(place)}>
					<span>{place.name}</span>
					<small>{describePlace(place)}</small>
				</button>
			</li>
		{/each}
	</ul>
	<p role="status">{message}</p>
</Dialog>

<style>
	label {
		font-weight: 650;
	}

	.field {
		display: flex;
		gap: 14px;
		margin-top: 8px;
	}

	input {
		flex: 1;
		min-height: 44px;
		padding: 0;
		border: 0;
		border-bottom: 2px solid var(--text);
		border-radius: 0;
		background: none;
		color: inherit;
		font: inherit;
	}

	input:focus-visible {
		border-color: var(--rain);
		outline: none;
	}

	.location {
		display: flex;
		align-items: center;
		gap: 10px;
		min-height: 48px;
		margin-top: 12px;
		color: var(--rain);
		font-weight: 600;
	}

	.location:disabled {
		color: var(--text-soft);
		cursor: default;
	}

	.result {
		display: flex;
		justify-content: space-between;
		align-items: center;
		gap: 16px;
		width: 100%;
		min-height: 48px;
		border-top: 1px solid var(--line);
		font-weight: 600;
		text-align: left;
	}

	small {
		color: var(--text-soft);
		font-size: 14px;
		font-weight: 400;
		text-align: right;
	}

	p {
		margin: 0;
		color: var(--text-soft);
	}
</style>
