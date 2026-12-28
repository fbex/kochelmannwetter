<script lang="ts">
	interface Operator {
		name?: string;
		street?: string;
		city?: string;
		email?: string;
		phone?: string;
		/** Labels of the required details that were not set when the app was built. */
		missing: string[];
	}

	let { operator }: { operator: Operator } = $props();
	const list = new Intl.ListFormat('de');
</script>

{#if operator.missing.length > 0}
	<p class="missing">
		<strong>Diese Angaben sind unvollständig.</strong>
		Es fehlen: {list.format(operator.missing)}.
	</p>
{/if}
{#if operator.name || operator.street || operator.city}
	<address>
		{#if operator.name}<span>{operator.name}</span>{/if}
		{#if operator.street}<span>{operator.street}</span>{/if}
		{#if operator.city}<span>{operator.city}</span>{/if}
	</address>
{/if}
{#if operator.email}
	<p>E-Mail: <a href="mailto:{operator.email}">{operator.email}</a></p>
{/if}
{#if operator.phone}
	<p>Telefon: <a href="tel:{operator.phone.replace(/[^\d+]/g, '')}">{operator.phone}</a></p>
{/if}

<style>
	address {
		font-style: normal;
	}

	span {
		display: block;
	}

	.missing {
		color: var(--warning);
	}
</style>
