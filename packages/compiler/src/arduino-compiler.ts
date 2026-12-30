import type { Program } from "./compiler.ts";
import type { Request, Result } from "./handler.ts";
import type { LibraryInput } from "./inputs.ts";
import {
	includedNames,
	isCompiled,
	libraryFile,
	selectCode,
	toLinkerInput,
} from "./library.ts";
import { LibraryIndex, supports } from "./library-index.ts";
import type { BoardFiles, BoardManifest, Manifest } from "./manifest.ts";
import { type Files, pack, unpack } from "./pack.ts";
import type { LibraryStore, StoredLibrary } from "./store.ts";
import { CompileError } from "./tools.ts";
import { compareVersions, satisfies } from "./versions.ts";
import { unzip } from "./zip.ts";

/** Compiled cores and libraries for some boards */
export interface ObjectSet {
	manifest: Manifest;
	/** Where to download an asset of the manifest */
	url(asset: string): string;
}

/** Does the actual work, like a worker */
export interface Runner {
	send(request: Request): Promise<Result>;
	stop(): void;
}

export interface CompilerOptions {
	objects: ObjectSet;
	store: LibraryStore;
	createRunner(): Runner;
	/** How many files of a library are compiled at the same time */
	threads: number;
	/** The libraries that can be installed */
	getIndex?(): Promise<LibraryIndex>;
}

export interface Target {
	/** FQBN, like arduino:avr:nano */
	board: string;
	/** Names in the Arduino library index, like Servo@1.2.2 */
	libraries: string[];
}

export type OnProgress = (compiled: number, total: number) => void;

interface ResolvedLibrary {
	name: string;
	version: string;
	dependencies: string[];
	include: string;
	/** Asset with the headers, or the files */
	headers: string | Files;
	/** Asset with the compiled library, or what still has to be compiled */
	objects: string | { sources: Files };
}

/**
 * "Servo@1.2.2" to a name and version. Can also be a repository, like
 * https://github.com/madhephaestus/ESP32Servo#3.0.7
 */
function parseSpecification(
	specification: string,
): [string, string | undefined] {
	const [name, version] = specification
		.replace(/^https:\/\/github\.com\/[^/]+\//, "")
		.split(/[@#]/);
	return [name, version];
}

async function checksumOf(data: Uint8Array): Promise<string> {
	const hash = await crypto.subtle.digest(
		"SHA-256",
		data as Uint8Array<ArrayBuffer>,
	);
	return [...new Uint8Array(hash)]
		.map((byte) => byte.toString(16).padStart(2, "0"))
		.join("");
}

/** Everything that these need, directly or not, with themselves first */
function withDependencies(
	names: string[],
	libraries: Map<string, ResolvedLibrary>,
): ResolvedLibrary[] {
	const found = new Set<ResolvedLibrary>();
	const queue = [...names];
	for (let name = queue.shift(); name; name = queue.shift()) {
		const library = libraries.get(name);
		if (!library || found.has(library)) continue;
		found.add(library);
		queue.push(...library.dependencies);
	}
	return [...found];
}

/**
 * Not every library says which others it needs. Those can use the ones that are
 * installed as well, if they include a header of them.
 */
function addUndeclaredDependencies(libraries: Map<string, ResolvedLibrary>) {
	const downloaded = [...libraries.values()].flatMap((library) =>
		typeof library.headers === "string" || typeof library.objects === "string"
			? []
			: [{ library, files: [library.headers, library.objects.sources] }],
	);
	for (const { library, files } of downloaded) {
		const included = files.flatMap((f) => [...includedNames(f)]);
		for (const {
			library: other,
			files: [headers],
		} of downloaded) {
			const isUsed = included.some((name) =>
				headers.has(`${other.include}/${name}`),
			);
			if (
				other !== library &&
				isUsed &&
				!library.dependencies.includes(other.name)
			)
				library.dependencies.push(other.name);
		}
	}
}

/** Compiles sketches, and the libraries they use that aren't compiled yet */
export class ArduinoCompiler {
	private options: CompilerOptions;
	private runner?: Runner;
	private index?: Promise<LibraryIndex>;
	private downloading = new Map<string, Promise<StoredLibrary>>();
	private compiling = new Map<string, Promise<Files>>();

	constructor(options: CompilerOptions) {
		this.options = options;
		const { boards } = options.objects.manifest;
		options.store
			.clean(Object.values(boards).map(({ version }) => version))
			.catch((error) => console.warn("Could not clean up libraries", error));
	}

	supports(board: string): boolean {
		return Object.hasOwn(this.options.objects.manifest.boards, board);
	}

	/** The version of a library that is already compiled for this board, if there is one */
	readyVersion(board: string, library: string): string | undefined {
		const { boards, libraries } = this.options.objects.manifest;
		if (
			!this.supports(board) ||
			!Object.hasOwn(boards[board].libraries, library)
		)
			return;
		return libraries[library].version;
	}

	/**
	 * Compiles a sketch to what a programmer uploads: Intel HEX in "hex", or for
	 * an ESP32 with base64 in "sketch". Rejects with a CompileError when there is
	 * a mistake in the sketch or in a library.
	 */
	async compile({
		sketch,
		...target
	}: Target & { sketch: string }): Promise<Program> {
		return (await this.getRunner().send({
			type: "compileSketch",
			sketch,
			...(await this.prepareTarget(target)),
		})) as Program;
	}

	/** Loads what is needed to compile, after this it also works without a connection */
	async prepare(target: Target): Promise<void> {
		await this.getRunner().send({
			type: "load",
			...(await this.prepareTarget(target)),
		});
	}

	/** Downloads and compiles libraries, and keeps the result for the next time */
	async install(target: Target, onProgress?: OnProgress): Promise<void> {
		await this.prepareTarget(target, onProgress);
	}

	private getRunner(): Runner {
		this.runner ??= this.options.createRunner();
		return this.runner;
	}

	private getBoard(fqbn: string): BoardManifest {
		if (!this.supports(fqbn)) {
			throw new CompileError(`The board ${fqbn} is not supported`);
		}
		return this.options.objects.manifest.boards[fqbn];
	}

	private async prepareTarget(
		{ board: fqbn, libraries: specifications }: Target,
		onProgress?: OnProgress,
	): Promise<{ board: BoardFiles; libraries: LibraryInput[] }> {
		const board = this.getBoard(fqbn);
		const requested = specifications.map(parseSpecification);
		const all = await this.resolve(board, requested);
		const used = withDependencies(
			requested.map(([name]) => name),
			all,
		);
		const objects = await this.getObjects(board, used, all, onProgress);
		return {
			board: this.withUrls(board),
			libraries: used.map((library, i) => ({
				...this.headersOf(library),
				objects: objects[i],
			})),
		};
	}

	private withUrls({
		version: _version,
		libraries: _libraries,
		remainder,
		...board
	}: BoardManifest): BoardFiles {
		const { url } = this.options.objects;
		return {
			...board,
			headers: url(board.headers),
			core: url(board.core),
			remainder: remainder && {
				...remainder,
				index: url(remainder.index),
				headers: url(remainder.headers),
				archives: url(remainder.archives),
			},
		};
	}

	private headersOf({ include, headers }: ResolvedLibrary) {
		const { url } = this.options.objects;
		return {
			include,
			headers: typeof headers === "string" ? url(headers) : headers,
		};
	}

	/** Finds these libraries and everything they need, and downloads what isn't here yet */
	private async resolve(
		board: BoardManifest,
		requested: [string, string | undefined][],
	): Promise<Map<string, ResolvedLibrary>> {
		const versions = new Map(requested);
		const resolved = new Map<string, ResolvedLibrary>();
		const queue: [string, string?][] = [...requested];
		for (let next = queue.shift(); next; next = queue.shift()) {
			const [name, constraint] = next;
			if (resolved.has(name)) continue;

			// What was asked for goes before what another library would like
			const wanted = versions.get(name) ?? constraint;
			const ready = this.findReady(board, name, wanted);
			if (ready) {
				resolved.set(name, ready);
				queue.push(...ready.dependencies.map((d): [string] => [d]));
				continue;
			}

			const library = await this.getLibrary(name, wanted);
			// Some libraries need another one, but only for other boards
			const dependencies = library.dependencies.filter((dependency) =>
				supports(dependency, board.architecture),
			);
			const directory = `/libraries/${libraryFile(name)}`;
			const files = unpack(library.files);
			const withDirectory = (isSource: boolean): Files =>
				new Map(
					[...files]
						.filter(([path]) => isCompiled(path) === isSource)
						.map(([path, data]) => [`${directory}/${path}`, data]),
				);
			const hasSource = [...files.keys()].some((p) => p.startsWith("src/"));
			resolved.set(name, {
				name,
				version: library.version,
				dependencies: dependencies.map((dependency) => dependency.name),
				include: hasSource ? `${directory}/src` : directory,
				headers: withDirectory(false),
				objects: { sources: withDirectory(true) },
			});
			queue.push(
				...dependencies.map((d): [string, string?] => [d.name, d.version]),
			);
		}
		addUndeclaredDependencies(resolved);
		return resolved;
	}

	/** A library that is already compiled for this board */
	private findReady(
		board: BoardManifest,
		name: string,
		constraint?: string,
	): ResolvedLibrary | undefined {
		if (!Object.hasOwn(board.libraries, name)) return;
		const library = this.options.objects.manifest.libraries[name];
		if (!satisfies(library.version, constraint)) return;
		return { name, ...library, ...board.libraries[name] };
	}

	private async getLibrary(
		name: string,
		constraint?: string,
	): Promise<StoredLibrary> {
		const [stored] = (
			await this.options.store.getVersions(name).catch(() => [])
		)
			.filter(({ version }) => satisfies(version, constraint))
			.sort((a, b) => compareVersions(b.version, a.version));
		if (stored) return stored;

		const key = `${name}@${constraint}`;
		const downloading =
			this.downloading.get(key) ??
			this.download(name, constraint).finally(() =>
				this.downloading.delete(key),
			);
		this.downloading.set(key, downloading);
		return downloading;
	}

	private getIndex(): Promise<LibraryIndex> {
		if (this.options.getIndex) return this.options.getIndex();
		this.index ??= LibraryIndex.download();
		this.index.catch(() => {
			this.index = undefined;
		});
		return this.index;
	}

	private async download(
		name: string,
		constraint?: string,
	): Promise<StoredLibrary> {
		const index = await this.getIndex();
		const release = index.find(name, constraint);
		if (!release) {
			throw new CompileError(
				`The library ${name}${constraint ? `@${constraint}` : ""} does not exist`,
			);
		}
		const response = await fetch(release.url);
		if (!response.ok) throw new Error(`${release.url}: ${response.status}`);
		const zip = new Uint8Array(await response.arrayBuffer());
		const checksum = `SHA-256:${await checksumOf(zip)}`;
		if (release.checksum.toLowerCase() !== checksum.toLowerCase()) {
			throw new Error(`${release.url} has another checksum: ${checksum}`);
		}

		const files = await unzip(zip, selectCode);
		const library: StoredLibrary = {
			name,
			version: release.version,
			dependencies: (release.dependencies ?? []).flatMap((dependency) => {
				const found = index.find(dependency.name, dependency.version);
				return found
					? [{ ...dependency, architectures: found.architectures ?? [] }]
					: [];
			}),
			files: pack(files),
		};
		await this.save(() => this.options.store.addLibrary(library));
		return library;
	}

	/** The compiled files or an asset with them for each of these, in the same order */
	private async getObjects(
		board: BoardManifest,
		used: ResolvedLibrary[],
		all: Map<string, ResolvedLibrary>,
		onProgress?: OnProgress,
	): Promise<(string | Files)[]> {
		let compiled = 0;
		let total = 0;
		for (const { objects } of used)
			if (typeof objects !== "string") total += objects.sources.size;
		const onFile = () => onProgress?.(++compiled, total);

		const result: (string | Files)[] = [];
		for (const library of used) {
			if (typeof library.objects === "string") {
				result.push(this.options.objects.url(library.objects));
				continue;
			}
			const { sources } = library.objects;
			const visible = withDependencies([library.name], all);
			const versions = visible.map(({ name, version }) => `${name}@${version}`);
			const key = `${board.version}/${versions.join("+")}`;
			const compiling =
				this.compiling.get(key) ??
				this.loadOrCompile(key, board, library, sources, visible, onFile);
			this.compiling.set(key, compiling);
			result.push(await compiling.finally(() => this.compiling.delete(key)));
		}
		return result;
	}

	private async loadOrCompile(
		key: string,
		board: BoardManifest,
		library: ResolvedLibrary,
		sources: Files,
		visible: ResolvedLibrary[],
		onFile: () => void,
	): Promise<Files> {
		const { store } = this.options;
		const stored = await store.getObjects(key).catch(() => undefined);
		if (stored) {
			for (const _ of sources) onFile();
			return unpack(stored);
		}
		const objects = toLinkerInput(
			board.board,
			libraryFile(library.name),
			await this.compileFiles(board, sources, visible, onFile),
		);
		await this.save(() => store.setObjects(key, pack(objects)));
		return objects;
	}

	/** Compiles the files of a library, a couple at the same time */
	private async compileFiles(
		board: BoardManifest,
		sources: Files,
		visible: ResolvedLibrary[],
		onFile: () => void,
	): Promise<Files> {
		const objects: Files = new Map();
		const queue = [...sources.keys()];
		const threads = Math.min(this.options.threads, queue.length);
		// Not the one that compiles sketches: that one stays available, and these
		// give back their memory when they are done
		const runners = Array.from({ length: threads }, () =>
			this.options.createRunner(),
		);
		const open = (runner: Runner) =>
			runner.send({
				type: "openLibrary",
				board: this.withUrls(board),
				libraries: visible.map((library) => ({
					...this.headersOf(library),
					objects: new Map(),
				})),
				sources,
			});
		try {
			// The first one downloads the compiler, so the others get it from the cache
			const isReady = runners.length ? open(runners[0]) : undefined;
			await Promise.all(
				runners.map(async (runner, i) => {
					await isReady;
					if (i > 0) await open(runner);
					for (let path = queue.shift(); path; path = queue.shift()) {
						const object = await runner.send({ type: "compileFile", path });
						objects.set(path, object as Uint8Array);
						onFile();
					}
				}),
			);
		} finally {
			for (const runner of runners) runner.stop();
		}
		return new Map(
			[...sources.keys()].map((path) => [
				path,
				objects.get(path) as Uint8Array,
			]),
		);
	}

	/** Storage can be full or turned off. Everything still works then, only slower. */
	private async save(action: () => Promise<void>) {
		try {
			await action();
		} catch (error) {
			console.warn("Could not keep a library", error);
		}
	}
}
