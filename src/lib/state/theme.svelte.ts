import { MediaQuery } from 'svelte/reactivity';
import { load, save } from './storage.ts';

type Mode = 'light' | 'dark';
const isMode = (value: unknown): value is Mode => value === 'light' || value === 'dark';

/** Follows the system until the user chooses a mode. app.html applies the stored choice early. */
export class Theme {
	#chosen = $state<Mode | null>(null);
	readonly #system = new MediaQuery('(prefers-color-scheme: dark)', false);
	readonly dark: boolean = $derived(this.#chosen ? this.#chosen === 'dark' : this.#system.current);

	restore(): void {
		this.#chosen = load('theme', isMode);
	}

	toggle(): void {
		this.#chosen = this.dark ? 'light' : 'dark';
		document.documentElement.dataset.theme = this.#chosen;
		save('theme', this.#chosen);
	}
}
