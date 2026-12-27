<script lang="ts">
	import { describeAlertPeriod, formatAlertEvent, SEVERITY_LABELS } from '#lib/format/describe.ts';
	import type { WeatherAlert } from '#lib/weather/types.ts';
	import Dialog from './Dialog.svelte';

	let {
		alerts,
		now,
		utcOffsetSeconds,
		onclose
	}: {
		alerts: WeatherAlert[];
		now: number;
		utcOffsetSeconds: number;
		onclose: () => void;
	} = $props();
</script>

<Dialog label="Amtliche Warnungen" {onclose}>
	{#each alerts as alert (alert.id)}
		<article>
			<p class="severity">{SEVERITY_LABELS[alert.severity]}</p>
			<h2>{formatAlertEvent(alert.event)}</h2>
			<p class="period">
				Gilt {describeAlertPeriod(alert, now, utcOffsetSeconds)}
				{#if alert.onset > now && alert.expires !== null}
					{describeAlertPeriod({ onset: now, expires: alert.expires }, now, utcOffsetSeconds)}
				{/if}
			</p>
			<p>{alert.description}</p>
			{#if alert.instruction}<p class="instruction">{alert.instruction}</p>{/if}
		</article>
	{/each}
	<footer>
		<span>Quelle: Deutscher Wetterdienst</span>
		<button onclick={onclose}>Schließen</button>
	</footer>
</Dialog>

<style>
	article + article {
		margin-top: 20px;
		padding-top: 20px;
		border-top: 1px solid var(--line);
	}

	h2 {
		margin: 0;
	}

	p {
		margin: 10px 0 0;
	}

	.severity {
		margin: 0;
		color: var(--warning);
		font-weight: 650;
	}

	.period {
		margin-top: 4px;
		color: var(--text-soft);
	}

	.instruction {
		white-space: pre-line;
	}

	footer {
		display: flex;
		justify-content: space-between;
		align-items: center;
		margin-top: 16px;
		color: var(--text-soft);
		font-size: 14px;
	}

	button {
		min-height: 44px;
		color: var(--text);
		font-size: 16px;
		font-weight: 600;
	}
</style>
