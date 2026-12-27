<script lang="ts">
	import { resolve } from '$app/paths';
</script>

<nav aria-label="Rechtliches">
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
