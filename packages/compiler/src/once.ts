/** Remembers what was loaded, but not when it failed: then it can be tried again */
export function once<V>(load: (key: string) => Promise<V>) {
	const loaded = new Map<string, Promise<V>>();
	return (key: string): Promise<V> => {
		const existing = loaded.get(key);
		if (existing) return existing;

		const promise = load(key);
		loaded.set(key, promise);
		promise.catch(() => loaded.delete(key));
		return promise;
	};
}
