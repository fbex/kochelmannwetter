<script lang="ts">
	import type { Snippet } from 'svelte';
	import { formatDegrees, formatNumber } from '../format/format.ts';
	import { IDLE_SCENE } from '../sky/scene.ts';
	import type { AirQualityResult, Forecast, Place } from '../weather/types.ts';
	import DayList from './DayList.svelte';
	import Facts from './Facts.svelte';
	import Horizon from './Horizon.svelte';
	import Icon from './Icon.svelte';
	import type { Moment } from './moment.ts';
	import PlaceTabs from './PlaceTabs.svelte';
	import ShareButton from './ShareButton.svelte';
	import Sky from './Sky.svelte';

	/**
	 * The usual, modern look of the app, the counterpart to Retro.svelte in src/lib/retro/. The layout
	 * above it keeps the state and the dialogs, this component only shows them.
	 */
	let {
		places,
		place,
		forecast,
		moment,
		age,
		notice,
		notes,
		ready,
		loading,
		saved,
		path,
		alert,
		hasRadar,
		airQuality,
		now,
		today,
		hours = $bindable(),
		heading = $bindable(),
		searchButton = $bindable(),
		favourite,
		dark,
		paused,
		overviewOpen,
		radarOpen,
		credits,
		onselect,
		onfavourite,
		onoverview,
		onsearch,
		onpause,
		ontheme,
		onradar,
		onalerts
	}: {
		places: Place[];
		place: Place | null;
		forecast: Forecast | null;
		/** The weather at the chosen moment. Null without a forecast. */
		moment: Moment | null;
		/** Age of an unconfirmed forecast, follows the label of the moment. */
		age: string;
		/** Takes the place of the weather when there is none. */
		notice: {
			title: string;
			text: string;
			failed: boolean;
			action: string;
			run: () => void;
		} | null;
		notes: { text: string; urgent: boolean }[];
		/** False in the prerendered page, which cannot know the stored places. */
		ready: boolean;
		loading: boolean;
		/** The forecast comes from an earlier visit and is not confirmed yet. */
		saved: boolean;
		/** Address of the place. Null if it cannot be shared. */
		path: string | null;
		alert: string | null;
		hasRadar: boolean;
		airQuality: AirQualityResult | null;
		now: number;
		today: string;
		/** Hours between now and the chosen moment. */
		hours: number;
		heading: HTMLHeadingElement | undefined;
		searchButton: HTMLButtonElement | undefined;
		/** Null if the place cannot become a favourite. */
		favourite: boolean | null;
		dark: boolean;
		paused: boolean;
		overviewOpen: boolean;
		radarOpen: boolean;
		credits: Snippet;
		onselect: (place: Place) => void;
		onfavourite: () => void;
		onoverview: () => void;
		onsearch: () => void;
		onpause: () => void;
		ontheme: () => void;
		onradar: () => void;
		onalerts: () => void;
	} = $props();
</script>

<main>
	<div
		class={['hero', { full: ready && !moment && !loading }]}
		style:view-transition-name={overviewOpen ? null : 'sky'}
	>
		<Sky scene={moment?.scene ?? IDLE_SCENE} {dark} paused={paused || overviewOpen || radarOpen} />
		<div class="page-width">
			<header>
				{#if places.length > 1}
					<button
						class="all-places"
						aria-label="{place ? `${place.name}, alle` : 'Alle'} Orte im Überblick"
						onclick={onoverview}
					>
						<Icon name="overview" />
						<span>{place?.name ?? 'Orte'}</span>
					</button>
				{/if}
				<div class={['tabs', { several: places.length > 1 }]}>
					<PlaceTabs {places} selected={place} {onselect} />
				</div>
				{#if place && favourite !== null}
					<button
						class="tool"
						aria-label="{place.name} als Favorit"
						aria-pressed={favourite}
						onclick={onfavourite}
					>
						<Icon name="star" filled={favourite} />
					</button>
				{/if}
				<button class="tool" aria-label="Ort suchen" bind:this={searchButton} onclick={onsearch}>
					<Icon name="search" />
				</button>
				<button
					class="tool"
					aria-label={paused ? 'Bewegung starten' : 'Bewegung anhalten'}
					onclick={onpause}
				>
					<Icon name={paused ? 'play' : 'pause'} />
				</button>
				<button
					class="tool"
					aria-label={dark ? 'Helles Design' : 'Dunkles Design'}
					onclick={ontheme}
				>
					<Icon name="theme" />
				</button>
			</header>

			<!-- Always there, because screen readers only announce changes of an existing element. -->
			<p class="visually-hidden" role="status">
				{#if place && forecast && !saved}
					Wetter in {place.name} ist geladen
				{:else if loading}
					Wetter wird geladen …
				{/if}
			</p>

			<div class={['now', { grounded: moment }]}>
				{#if moment && forecast && place}
					<h1 class="visually-hidden" tabindex="-1" bind:this={heading}>
						Wetter in {place.name}
					</h1>
					<p class="when">{moment.label}<span class="age">{age}</span></p>
					<p class="temperature">{formatDegrees(moment.sample.temperature)}</p>
					<p class="outlook">{moment.outlook}</p>
					<p class="details">
						Gefühlt {formatDegrees(moment.sample.feelsLike)}, Wind
						{formatNumber(moment.sample.windSpeed)} km/h
					</p>
					{#if hasRadar || path || alert}
						<div class={['actions', { shared: hasRadar && alert }]}>
							{#if hasRadar}
								<button class="action" aria-label="Regenradar" onclick={onradar}>
									<Icon name="radar" />
									<span class="long">Regenradar</span><span class="short">Radar</span>
								</button>
							{/if}
							{#if path}
								{#key path}<ShareButton name={place.name} {path} />{/key}
							{/if}
							{#if alert}
								<button class="alert" onclick={onalerts}>
									<Icon name="warning" />
									<span>{alert}</span>
								</button>
							{/if}
						</div>
					{/if}
					{#each notes as { text, urgent } (text)}
						<p class="details" role={urgent ? 'status' : undefined}>{text}</p>
					{/each}
				{:else if notice}
					<h1 class="outlook" tabindex="-1" bind:this={heading}>{notice.title}</h1>
					<p class="details" role={notice.failed ? 'alert' : undefined}>{notice.text}</p>
					<button class="action" onclick={notice.run}>
						{#if notice.action === 'Ort suchen'}<Icon name="search" />{/if}
						{notice.action}
					</button>
				{:else}
					<h1 class="visually-hidden">Kochelmannwetter</h1>
					<p class="when" aria-hidden="true">{ready ? 'Wetter wird geladen …' : ''}</p>
					<noscript><p class="outlook">Diese Seite braucht JavaScript.</p></noscript>
				{/if}
			</div>
		</div>
		{#if moment && forecast}
			<Horizon
				{forecast}
				start={now}
				bind:hours
				label={moment.shortLabel}
				valueText="{moment.label}, {formatDegrees(moment.sample.temperature)}, {moment.outlook}"
			/>
		{/if}
	</div>

	{#if forecast && place}
		<div class="page-width overview">
			<DayList days={forecast.daily.filter(({ date }) => date >= today)} {today} />
			<Facts {forecast} {place} {today} {now} {airQuality} />
		</div>
	{/if}
</main>

<footer class="page-width">{@render credits()}</footer>

<style>
	/* Keeps the footer below the screen, so that it does not jump when the forecast arrives. */
	main {
		min-height: calc(100svh + var(--behind-toolbar));
	}

	.hero {
		position: relative;
		isolation: isolate;
		min-height: var(--sky-height);
		overflow: hidden;
		background: linear-gradient(#1f3a63, #6f8db3);
		color: #fff;
	}

	/* Without the temperature curve, no ground follows. The sky reaches the edge of the screen. */
	.full {
		height: calc(var(--sky-height) + var(--behind-toolbar));
	}

	header {
		display: flex;
		align-items: center;
		gap: 4px 12px;
		padding-top: 14px;
	}

	.tabs {
		display: flex;
		flex: 1;
	}

	.all-places {
		display: flex;
		gap: 9px;
		align-items: center;
		min-width: 44px;
		height: 44px;
		margin-left: -11px;
		padding-inline: 11px;
	}

	/* The tabs next to it show the name. */
	.all-places span {
		display: none;
	}

	.tool {
		display: grid;
		flex: none;
		place-items: center;
		width: 44px;
		height: 44px;
	}

	.now {
		padding-top: clamp(14px, 5vh, 88px);
		text-shadow: 0 1px 24px #0005;
	}

	/* Keeps the text clear of the curve and the label of its knob. A long text makes the sky taller. */
	.grounded {
		padding-bottom: 232px;
	}

	.when {
		margin: 0;
		font-size: 17px;
		font-weight: 550;
	}

	.age {
		font-weight: 400;
	}

	/* Large and light. The strokes stay as strong as those of the sentence below. */
	.temperature {
		margin: 0 0 0 -0.055em;
		font-size: clamp(144px, 27vh, 340px);
		font-weight: 300;
		line-height: 0.94;
		letter-spacing: -0.065em;
	}

	.outlook {
		max-width: 15em;
		margin: 14px 0 0;
		font-size: clamp(26px, 1.4vw + 20px, 52px);
		font-weight: 500;
		line-height: 1.12;
		letter-spacing: -0.03em;
		text-wrap: balance;
	}

	.details {
		max-width: 34em;
		margin: 10px 0 0;
		font-size: 17px;
	}

	@media (prefers-reduced-motion: no-preference) {
		.now > :global(*) {
			animation: rise 0.7s cubic-bezier(0.2, 0.8, 0.2, 1) backwards;
		}

		.now > :global(:nth-child(n + 4)) {
			animation-delay: 0.08s;
		}

		@keyframes rise {
			from {
				opacity: 0;
				translate: 0 14px;
			}
		}
	}

	.actions {
		position: relative;
		display: flex;
		flex-wrap: wrap;
		gap: 10px;
		margin-top: 18px;
	}

	.alert,
	.action,
	.actions > :global(.share) {
		display: inline-flex;
		align-items: center;
		gap: 10px;
		min-height: 44px;
		padding: 6px 16px 6px 12px;
		border-radius: 22px;
		background: #10141c8c;
		box-shadow: inset 0 0 0 1px #ffffff2e;
		backdrop-filter: blur(18px) saturate(1.5);
		font-weight: 600;
		text-align: left;
	}

	.alert {
		color: #ffd48a;
		font-size: 15px;
	}

	.action {
		padding-inline: 16px;
	}

	.short {
		display: none;
	}

	.now > .action {
		margin-top: 18px;
	}

	.overview {
		display: grid;
		grid-template-columns: minmax(0, 1.55fr) minmax(0, 1fr);
		gap: clamp(32px, 6vw, 88px);
		/* The first heading starts below the screen, not behind the toolbar. */
		padding-block: max(48px, var(--behind-toolbar)) 36px;
	}

	footer {
		display: flex;
		flex-wrap: wrap;
		justify-content: space-between;
		gap: 6px 48px;
		padding-block: 16px 34px;
		color: var(--text-soft);
		font-size: 14px;
	}

	@media (max-width: 780px) {
		.overview {
			grid-template-columns: minmax(0, 1fr);
		}

		header {
			gap: 0;
		}

		/* Phones have no room for the tabs. The button names the place and leads to all others. */
		.several {
			display: none;
		}

		.all-places {
			flex: 1;
		}

		.all-places span {
			display: block;
			overflow: hidden;
			font-size: 18px;
			font-weight: 650;
			text-overflow: ellipsis;
			white-space: nowrap;
		}

		.now {
			padding-top: clamp(8px, 2.5vh, 24px);
		}

		/* Side by side, so that the curve and its hours stay on the screen. */
		.now:has(.alert) .temperature {
			font-size: clamp(132px, 23vh, 340px);
		}

		/* Next to the line above, because the row has no room left. */
		.actions > :global(.share) {
			position: absolute;
			right: 0;
			bottom: calc(100% + 8px);
			padding-inline: 11px;
		}

		.shared {
			flex-wrap: nowrap;
			gap: 8px;
		}

		.shared > * {
			gap: 7px;
			padding-inline: 11px 13px;
		}

		.shared .action {
			flex: none;
		}

		.shared .long {
			display: none;
		}

		.shared .short {
			display: inline;
		}
	}
</style>
