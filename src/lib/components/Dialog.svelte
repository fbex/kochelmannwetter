<script lang="ts">
	import type { Snippet } from 'svelte';
	import type { Attachment } from 'svelte/attachments';

	/** Native modal dialog. It is open as long as it is rendered. */
	let { label, onclose, children }: { label: string; onclose: () => void; children: Snippet } =
		$props();

	const openModal: Attachment<HTMLDialogElement> = (dialog) => {
		const opener = document.activeElement;
		dialog.showModal();
		// The browser returns the focus only if the dialog is closed, not if it is removed.
		return () => {
			if (opener instanceof HTMLElement) opener.focus();
		};
	};
</script>

<!-- The backdrop belongs to the dialog element, so a click on it targets the dialog itself. -->
<dialog
	class="window"
	aria-label={label}
	{@attach openModal}
	{onclose}
	onclick={(event) => {
		if (event.target === event.currentTarget) event.currentTarget.close();
	}}
>
	<div>{@render children()}</div>
</dialog>

<style>
	dialog {
		width: min(480px, calc(100vw - 32px));
		max-height: calc(100dvh - 96px);
		margin: 72px auto auto;
		padding: 0;
		border: 0;
		border-radius: 22px;
		background: var(--background);
		box-shadow: 0 24px 80px #0008;
		color: var(--text);
	}

	dialog::backdrop {
		background: #05070b80;
		backdrop-filter: blur(10px);
	}

	div {
		padding: 22px;
	}
</style>
