<script lang="ts">
	import { resolve } from '$app/paths';
</script>

<!-- Full page loads, so that a bot check of Cloudflare can appear in front of these pages. -->
<nav aria-label="Rechtliches" data-sveltekit-reload>
	<a href={resolve('/(legal)/impressum')}>Impressum</a>
	<a href={resolve('/(legal)/datenschutz')}>Datenschutz</a>
</nav>

<style>
	nav {
		display: flex;
		gap: 24px;
	}

	a {
		display: inline-flex;
		align-items: center;
		min-height: 44px;
	}
</style>
