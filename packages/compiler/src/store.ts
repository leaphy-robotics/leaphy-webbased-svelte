import type { LibraryDependency } from "./library-index.ts";

/** A downloaded library, to compile it for another board without a connection */
export interface StoredLibrary {
	name: string;
	version: string;
	/** Those that are in the library index, with the architectures they are for */
	dependencies: (LibraryDependency & { architectures: string[] })[];
	/** Its code, packed */
	files: Uint8Array;
}

/** Keeps libraries that were installed */
export interface LibraryStore {
	/** All versions of a library that are here */
	getVersions(name: string): Promise<StoredLibrary[]>;
	addLibrary(library: StoredLibrary): Promise<void>;
	/** Compiled objects, packed. The key starts with the version of the board. */
	getObjects(key: string): Promise<Uint8Array | undefined>;
	setObjects(key: string, objects: Uint8Array): Promise<void>;
	/** Removes objects for boards that don't have one of these versions anymore */
	clean(boardVersions: string[]): Promise<void>;
}

/** Forgets everything when the page closes */
export class MemoryStore implements LibraryStore {
	private libraries = new Map<string, StoredLibrary>();
	private objects = new Map<string, Uint8Array>();

	async getVersions(name: string) {
		return [...this.libraries.values()].filter((l) => l.name === name);
	}
	async addLibrary(library: StoredLibrary) {
		this.libraries.set(`${library.name}@${library.version}`, library);
	}
	async getObjects(key: string) {
		return this.objects.get(key);
	}
	async setObjects(key: string, objects: Uint8Array) {
		this.objects.set(key, objects);
	}
	async clean() {}
}

function finished<T>(request: IDBRequest<T>): Promise<T> {
	return new Promise((resolve, reject) => {
		request.onsuccess = () => resolve(request.result);
		request.onerror = () => reject(request.error);
	});
}

const DATABASE = "arduino-libraries";

/** Keeps libraries in IndexedDB */
export class BrowserStore implements LibraryStore {
	private database?: Promise<IDBDatabase>;

	private open(): Promise<IDBDatabase> {
		if (this.database) return this.database;

		const request = indexedDB.open(DATABASE, 1);
		request.onupgradeneeded = () => {
			request.result.createObjectStore("libraries", {
				keyPath: ["name", "version"],
			});
			request.result.createObjectStore("objects");
		};
		this.database = finished(request);
		this.database.catch(() => {
			this.database = undefined;
		});
		return this.database;
	}

	private async run<T>(
		name: "libraries" | "objects",
		mode: IDBTransactionMode,
		action: (store: IDBObjectStore) => IDBRequest<T>,
	): Promise<T> {
		const database = await this.open();
		return finished(action(database.transaction(name, mode).objectStore(name)));
	}

	getVersions(name: string): Promise<StoredLibrary[]> {
		const versions = IDBKeyRange.bound([name], [name, []]);
		return this.run("libraries", "readonly", (store) => store.getAll(versions));
	}
	async addLibrary(library: StoredLibrary) {
		await this.run("libraries", "readwrite", (store) => store.put(library));
	}
	getObjects(key: string): Promise<Uint8Array | undefined> {
		return this.run("objects", "readonly", (store) => store.get(key));
	}
	async setObjects(key: string, objects: Uint8Array) {
		await this.run("objects", "readwrite", (store) => store.put(objects, key));
	}

	async clean(boardVersions: string[]) {
		const keys = await this.run("objects", "readonly", (store) =>
			store.getAllKeys(),
		);
		for (const key of keys) {
			const isCurrent = boardVersions.some((version) =>
				String(key).startsWith(`${version}/`),
			);
			if (!isCurrent)
				await this.run("objects", "readwrite", (store) => store.delete(key));
		}
	}
}
