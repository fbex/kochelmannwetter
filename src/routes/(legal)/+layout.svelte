<script lang="ts">
	import { page } from '$app/state';
	import { resolve } from '$app/paths';
	import LegalLinks from '#lib/components/LegalLinks.svelte';
	import type { LayoutProps } from './$types';

	let { children }: LayoutProps = $props();

	const title = $derived(page.route.id === '/(legal)/impressum' ? 'Impressum' : 'Datenschutz');
</script>

<svelte:head>
	<title>{title} · Kochelmannwetter</title>
	<!-- Keeps the name and address of a private person out of search results. -->
	<meta name="robots" content="noindex" />
</svelte:head>

<!-- The sky at rest: the same colours and horizon as the app, without its movement. -->
<header>
	<div class="page-width">
		<a href={resolve('/')}>Zurück zum Wetter</a>
		<h1>{title}</h1>
	</div>
	<svg viewBox="0 0 1200 60" preserveAspectRatio="none" aria-hidden="true">
		<path
			class="ground"
			d="M0 34C110 34 180 50 310 50C520 50 640 34 780 28C900 22 930 8 1040 8C1110 8 1150 12 1200 12V61H0z"
		/>
		<path
			class="line"
			d="M0 34C110 34 180 50 310 50C520 50 640 34 780 28C900 22 930 8 1040 8C1110 8 1150 12 1200 12"
		/>
	</svg>
</header>

<main class="page-width">{@render children()}</main>

<footer class="page-width"><LegalLinks /></footer>

<style>
	header {
		position: relative;
		padding-block: 14px 92px;
		background: linear-gradient(#22344c, #7d8ea3);
		color: #fff;
	}

	header a {
		display: inline-flex;
		align-items: center;
		min-height: 44px;
		font-weight: 600;
	}

	h1 {
		margin: 28px 0 0;
		font-size: clamp(40px, 7vw, 76px);
		font-stretch: 88%;
		font-weight: 600;
		line-height: 1;
		letter-spacing: -0.035em;
	}

	svg {
		position: absolute;
		inset: auto 0 -1px;
		width: 100%;
		height: 60px;
	}

	.ground {
		fill: var(--background);
	}

	.line {
		fill: none;
		stroke: #fff;
		stroke-opacity: 0.85;
		stroke-width: 2;
		vector-effect: non-scaling-stroke;
	}

	/* The heading of each section stands beside its text, on phones above it. */
	main {
		padding-block: 20px 40px;
	}

	main :global(section) {
		display: grid;
		grid-template-columns: minmax(0, 1fr) minmax(0, 2fr);
		gap: 0 clamp(32px, 6vw, 88px);
		padding-block: 26px;
	}

	main :global(section + section) {
		border-top: 1px solid var(--line);
	}

	main :global(section > div) {
		max-width: 40em;
		overflow-wrap: break-word;
	}

	main :global(p) {
		margin: 0 0 12px;
	}

	main :global(p:last-child) {
		margin-bottom: 0;
	}

	main :global(address) {
		margin-bottom: 12px;
	}

	footer {
		padding-bottom: 34px;
		color: var(--text-soft);
		font-size: 14px;
	}

	@media (max-width: 780px) {
		main :global(section) {
			grid-template-columns: minmax(0, 1fr);
		}
	}
</style>
