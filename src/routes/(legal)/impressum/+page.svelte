<script lang="ts">
	import Operator from '#lib/components/Operator.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
</script>

<section>
	<h2>Wer dahintersteht</h2>
	<div><Operator operator={data.operator} /></div>
</section>

<section>
	<h2>Nicht Kachelmannwetter</h2>
	<div>
		<p>
			Kochelmannwetter ist ein privates Hobbyprojekt ohne Werbung und Einnahmen. Es hat nichts mit
			Kachelmannwetter oder Jörg Kachelmann zu tun.
		</p>
	</div>
</section>

<section>
	<h2>Woher das Wetter kommt</h2>
	<div>
		<p>
			Die Vorhersage stammt von <a href="https://open-meteo.com/">Open-Meteo</a> (CC BY 4.0), die
			Warnungen vom <a href="https://www.dwd.de/">Deutschen Wetterdienst</a> über
			<a href="https://brightsky.dev/">Bright Sky</a>.
		</p>
		<p>
			Vorhersagen können falsch sein, und Warnungen können hier fehlen. Verlass dich bei Unwetter
			auf die amtlichen Warnungen des Deutschen Wetterdienstes.
		</p>
	</div>
</section>
