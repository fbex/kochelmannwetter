/** Local storage that never throws: it can be blocked, full or hold broken data. */

const PREFIX = 'kochelmannwetter:';

export function load<T>(key: string, isValid: (value: unknown) => value is T): T | null {
	try {
		const value: unknown = JSON.parse(localStorage.getItem(PREFIX + key) ?? 'null');
		return isValid(value) ? value : null;
	} catch {
		return null;
	}
}

export function save(key: string, value: unknown): void {
	try {
		localStorage.setItem(PREFIX + key, JSON.stringify(value));
	} catch {
		// The app works without it, only the choice is forgotten on the next visit.
	}
}
