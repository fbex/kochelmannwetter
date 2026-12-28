<script lang="ts">
	/** `path` leads to the same place in the retro look. */
	let { path }: { path: string } = $props();
</script>

<!-- The weather frog of the retro look, see src/lib/retro/. -->
<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- the page has resolved the path -->
<a href={path}>
	<svg viewBox="0 0 26 20" shape-rendering="crispEdges" aria-hidden="true">
		<path
			fill="#000000"
			d="M3 0h5v1h-5zM18 0h5v1h-5zM2 1h1v1h-1zM8 1h1v1h-1zM17 1h1v1h-1zM23 1h1v1h-1zM1 2h1v1h-1zM9 2h1v1h-1zM16 2h1v1h-1zM24 2h1v1h-1zM1 3h1v1h-1zM9 3h8v1h-8zM24 3h1v1h-1zM1 4h1v1h-1zM24 4h1v1h-1zM1 5h1v1h-1zM24 5h1v1h-1zM1 6h1v1h-1zM24 6h1v1h-1zM0 7h1v1h-1zM11 7h1v1h-1zM14 7h1v1h-1zM25 7h1v1h-1zM0 8h1v1h-1zM2 8h1v1h-1zM23 8h1v1h-1zM25 8h1v1h-1zM0 9h1v1h-1zM3 9h2v1h-2zM21 9h2v1h-2zM25 9h1v1h-1zM1 10h1v1h-1zM5 10h16v1h-16zM24 10h1v1h-1zM2 11h1v1h-1zM23 11h1v1h-1zM2 12h2v1h-2zM22 12h2v1h-2zM1 13h1v1h-1zM4 13h1v1h-1zM21 13h1v1h-1zM24 13h1v1h-1zM0 14h1v1h-1zM5 14h1v1h-1zM20 14h1v1h-1zM25 14h1v1h-1zM0 15h1v1h-1zM5 15h1v1h-1zM20 15h1v1h-1zM25 15h1v1h-1zM0 16h1v1h-1zM6 16h1v1h-1zM19 16h1v1h-1zM25 16h1v1h-1zM0 17h2v1h-2zM6 17h1v1h-1zM19 17h1v1h-1zM24 17h2v1h-2zM0 18h1v1h-1zM7 18h12v1h-12zM25 18h1v1h-1zM0 19h8v1h-8zM18 19h8v1h-8z"
		/>
		<path
			fill="#33cc33"
			d="M3 1h5v1h-5zM18 1h5v1h-5zM2 2h2v1h-2zM7 2h2v1h-2zM17 2h2v1h-2zM22 2h2v1h-2zM2 3h1v1h-1zM8 3h1v1h-1zM17 3h1v1h-1zM23 3h1v1h-1zM2 4h1v1h-1zM8 4h1v1h-1zM17 4h1v1h-1zM23 4h1v1h-1zM2 5h2v1h-2zM7 5h12v1h-12zM22 5h2v1h-2zM2 6h22v1h-22zM1 7h10v1h-10zM12 7h2v1h-2zM15 7h10v1h-10zM1 8h1v1h-1zM3 8h20v1h-20zM24 8h1v1h-1zM1 9h2v1h-2zM5 9h16v1h-16zM23 9h2v1h-2zM2 10h3v1h-3zM21 10h3v1h-3zM3 11h3v1h-3zM20 11h3v1h-3zM4 12h2v1h-2zM20 12h2v1h-2zM2 13h2v1h-2zM5 13h1v1h-1zM20 13h1v1h-1zM22 13h2v1h-2zM1 14h4v1h-4zM6 14h1v1h-1zM19 14h1v1h-1zM21 14h4v1h-4zM1 15h2v1h-2zM4 15h1v1h-1zM6 15h1v1h-1zM19 15h1v1h-1zM21 15h1v1h-1zM23 15h2v1h-2zM1 16h2v1h-2zM4 16h2v1h-2zM7 16h1v1h-1zM18 16h1v1h-1zM20 16h2v1h-2zM23 16h2v1h-2zM2 17h2v1h-2zM5 17h1v1h-1zM7 17h2v1h-2zM17 17h2v1h-2zM20 17h1v1h-1zM22 17h2v1h-2zM1 18h6v1h-6zM19 18h6v1h-6z"
		/>
		<path
			fill="#66ccff"
			d="M4 2h3v1h-3zM19 2h3v1h-3zM3 3h2v1h-2zM7 3h1v1h-1zM18 3h1v1h-1zM21 3h2v1h-2zM3 4h2v1h-2zM7 4h1v1h-1zM18 4h1v1h-1zM21 4h2v1h-2zM4 5h3v1h-3zM19 5h3v1h-3z"
		/>
		<path fill="#000000" d="M5 3h2v1h-2zM19 3h2v1h-2zM5 4h2v1h-2zM19 4h2v1h-2z" />
		<path
			fill="#99ff66"
			d="M9 4h8v1h-8zM6 11h2v1h-2zM18 11h2v1h-2zM6 12h1v1h-1zM19 12h1v1h-1zM6 13h1v1h-1zM19 13h1v1h-1zM7 14h1v1h-1zM18 14h1v1h-1zM7 15h1v1h-1zM18 15h1v1h-1zM8 16h1v1h-1zM17 16h1v1h-1zM9 17h8v1h-8z"
		/>
		<path
			fill="#ffffcc"
			d="M8 11h10v1h-10zM7 12h12v1h-12zM7 13h12v1h-12zM8 14h10v1h-10zM8 15h10v1h-10zM9 16h8v1h-8z"
		/>
		<path
			fill="#009933"
			d="M3 15h1v1h-1zM22 15h1v1h-1zM3 16h1v1h-1zM22 16h1v1h-1zM4 17h1v1h-1zM21 17h1v1h-1z"
		/>
	</svg>
	Wie früher
</a>

<style>
	a {
		display: inline-flex;
		align-items: center;
		gap: 8px;
		min-height: 44px;
	}

	svg {
		flex: none;
		width: 26px;
		height: 20px;
	}
</style>
