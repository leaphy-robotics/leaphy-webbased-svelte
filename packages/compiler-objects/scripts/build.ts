/**
 * Builds assets/: the Arduino core of every board, and the libraries that blocks
 * use. To update a library, change its version in dependencies.ts of the blocks
 * package and run this. Only what changed is compiled again.
 */
import { createHash } from "node:crypto";
import { once } from "node:events";
import { existsSync } from "node:fs";
import { mkdir, rename, rm, writeFile } from "node:fs/promises";
import { availableParallelism } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { Worker } from "node:worker_threads";
import { gzipSync } from "node:zlib";
import {
	type AvrBoard,
	type Board,
	type BoardManifest,
	type CompileOptions,
	type Files,
	HEADER,
	libraryFile,
	type Manifest,
	pack,
	preprocessorFlags,
	readArchive,
	readSymbols,
	runTool,
	SOURCE,
	selectObjects,
	TOOLCHAINS,
	type ToolchainName,
	toLinkerInput,
	unpack,
} from "@leaphy-robotics/compiler/core";
import { readTool, toolLoader } from "@leaphy-robotics/compiler/node";
import { BOARDS } from "../src/boards.ts";
import { avrSdk } from "./avr-sdk.ts";
import type { CompileJob } from "./compile-worker.ts";
import {
	addPrefix,
	CACHE,
	download,
	libraryDirectory,
	read,
	readDirectories,
	readDirectory,
	type SourceDirectory,
} from "./files.ts";
import { type LockedLibrary, lockLibraries, saveLock } from "./lock.ts";
import type { Runtime, Sdk } from "./sdk.ts";
import { xtensaSdk } from "./xtensa-sdk.ts";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const ASSETS = path.join(ROOT, "assets");
/** Takes the place of the assets when everything worked */
const OUTPUT = path.join(CACHE, "assets");

/**
 * FastLED is huge, most of it is for effects and for other chips. Of these
 * libraries only what their main header offers ends up in the assets.
 */
const MAIN_HEADER_ONLY: Record<string, string> = { FastLED: "FastLED.h" };

const MAX_THREADS = Math.max(1, Math.min(6, availableParallelism() - 2));

type SourceOptions = Omit<CompileOptions, "loadTool">;

/** A hash of everything that has an influence on the compiled sources */
async function hashInputs(
	sources: Files,
	{ headers, ...options }: SourceOptions,
): Promise<string> {
	const hash = createHash("sha256").update(JSON.stringify(options));
	for (const tool of ["cc1", "cc1plus", "as"] as const)
		hash.update(await readTool(options.board.toolchain, tool));
	for (const files of [headers, sources])
		for (const [file, data] of files)
			hash.update(`${file}:${data.length}\n`).update(data);
	return hash.digest("hex");
}

/** Compiles sources, or returns the objects of an earlier build when nothing changed */
async function compileAll(
	sources: Files,
	options: SourceOptions,
): Promise<Files> {
	const hash = await hashInputs(sources, options);
	const cached = path.join(CACHE, "objects", hash);
	if (existsSync(cached)) return unpack(await read(cached));

	const objects = await compileInThreads(sources, options);
	await mkdir(path.dirname(cached), { recursive: true });
	await writeFile(`${cached}.tmp`, pack(objects));
	await rename(`${cached}.tmp`, cached);
	return objects;
}

/** Compiles sources with a couple of threads, and returns the objects in the same order */
async function compileInThreads(
	sources: Files,
	options: SourceOptions,
): Promise<Files> {
	// Sources can include each other too
	const headers = new Map([...options.headers, ...sources]);
	const threads = Math.min(MAX_THREADS, Math.ceil(sources.size / 4));
	const results = await Promise.all(
		Array.from({ length: threads }, async (_, thread) => {
			const job: CompileJob = {
				...options,
				headers,
				sources: new Map([...sources].filter((_, i) => i % threads === thread)),
			};
			const worker = new Worker(new URL("compile-worker.ts", import.meta.url), {
				workerData: job,
			});
			const [objects] = await once(worker, "message");
			return objects as Files;
		}),
	);
	const objects = new Map(results.flatMap((files) => [...files]));
	return new Map(
		[...sources.keys()].map((file) => [file, objects.get(file) as Uint8Array]),
	);
}

/** Keeps the objects of which the header is included by this one, and what those use */
async function selectForHeader(
	header: string,
	objects: Files,
	options: SourceOptions,
): Promise<Files> {
	const { board, headers, flags } = options;
	const preprocessed = await runTool(
		await toolLoader(board.toolchain)("cc1plus"),
		[
			"-E",
			"-quiet",
			...TOOLCHAINS[board.toolchain].compilerFlags(board, "cpp", flags),
			...preprocessorFlags(options),
			"/main.cpp",
			"-o",
			"/out.ii",
		],
		new Map([
			...headers,
			[
				"/main.cpp",
				new TextEncoder().encode(
					`#include <Arduino.h>\n#include <${header}>\n`,
				),
			],
		]),
		"/out.ii",
	);
	const withoutExtension = (file: string) => file.replace(/(\.[a-z]+)+$/i, "");
	const included = new Set(
		[
			...new TextDecoder().decode(preprocessed).matchAll(/^# \d+ "(.+?)"/gm),
		].map(([, file]) => withoutExtension(file)),
	);

	const all = [...objects].map(([file, data]) => ({
		file,
		data,
		symbols: readSymbols(data),
	}));
	const main = all.filter(({ file }) => included.has(withoutExtension(file)));
	const used = selectObjects(
		main.map(({ symbols }) => symbols),
		all,
	);
	return new Map(
		all
			.filter((object) => main.includes(object) || used.includes(object))
			.map(({ file, data }) => [file, data]),
	);
}

const assets = new Map<string, string>();

/** Writes an asset, or returns the name of an earlier one with the same contents */
async function writeAsset(name: string, data: Uint8Array): Promise<string> {
	const hash = createHash("sha256").update(data).digest("hex");
	const existing = assets.get(hash);
	if (existing) return existing;
	assets.set(hash, name);

	const compressed = gzipSync(data, { level: 9 });
	const file = path.join(OUTPUT, `${name}.bin`);
	await mkdir(path.dirname(file), { recursive: true });
	await writeFile(file, compressed);
	console.log(`${name}: ${Math.round(compressed.length / 1024)} KB`);
	return name;
}

interface Library extends LockedLibrary {
	/** Name in the assets */
	file: string;
	directory: SourceDirectory;
	headers: Files;
	sources: Files;
}

async function loadLibraries(
	lock: LockedLibrary[],
): Promise<Map<string, Library>> {
	const libraries = await Promise.all(
		lock.map(async (locked): Promise<[string, Library]> => {
			const file = libraryFile(locked.name);
			const directory = libraryDirectory(
				await download(locked),
				`/libraries/${file}`,
			);
			return [
				locked.name,
				{
					...locked,
					file,
					directory,
					headers: await readDirectory(directory, HEADER),
					sources: await readDirectory(directory, SOURCE),
				},
			];
		}),
	);
	return new Map(libraries);
}

/** A library with everything it needs on this board, itself first */
function withDependencies(
	name: string,
	libraries: Map<string, Library>,
	toolchain: ToolchainName,
	found = new Set<Library>(),
): Set<Library> {
	const library = libraries.get(name);
	if (!library) throw new Error(`${name} is not in the lock file`);
	if (found.has(library) || !library.toolchains.includes(toolchain))
		return found;
	found.add(library);
	for (const dependency of library.dependencies)
		withDependencies(dependency, libraries, toolchain, found);
	return found;
}

function loadSdk(board: Board, libraries: Library[]): Promise<Sdk> {
	if (board.toolchain === "avr") {
		const isAvr = (other: Board): other is AvrBoard =>
			other.toolchain === "avr";
		return avrSdk(board, Object.values(BOARDS).filter(isAvr));
	}
	return xtensaSdk(
		board,
		new Map(
			libraries.flatMap(({ headers, sources }) => [...headers, ...sources]),
		),
	);
}

async function buildBoard(
	fqbn: string,
	libraries: Map<string, Library>,
): Promise<BoardManifest> {
	const board = BOARDS[fqbn];
	const name = fqbn.split(":")[2];
	const supported = [...libraries.values()].filter(({ toolchains }) =>
		toolchains.includes(board.toolchain),
	);
	const sdk = await loadSdk(board, supported);
	const { systemIncludes, includes, flags } = sdk;
	const options = {
		board,
		flags,
		systemIncludes,
		includes,
		headers: sdk.headers,
	};

	const builtInSources = await readDirectories(sdk.builtInLibraries, SOURCE);
	const coreSources = await readDirectory(sdk.core, SOURCE);
	const coreOptions = {
		...options,
		board: { ...board, defines: [...board.defines, ...sdk.coreDefines] },
		// The variant of the ESP32 includes source files of these
		headers: new Map([...sdk.headers, ...builtInSources, ...coreSources]),
	};
	const variant = await compileAll(
		await readDirectory(sdk.variant, SOURCE),
		coreOptions,
	);
	const core = new Map([
		...(await compileAll(coreSources, coreOptions)),
		...(await compileAll(builtInSources, options)),
	]);

	const entries: BoardManifest["libraries"] = {};
	const allObjects = [...variant.values(), ...core.values()];
	for (const library of supported) {
		const used = [
			...withDependencies(library.name, libraries, board.toolchain),
		];
		const libraryOptions = {
			...options,
			headers: new Map([
				...sdk.headers,
				...used.flatMap(({ headers }) => [...headers]),
			]),
			includes: [...used.map(({ directory }) => directory.to), ...includes],
		};
		let objects = await compileAll(library.sources, libraryOptions);
		const header = MAIN_HEADER_ONLY[library.name];
		if (header)
			objects = await selectForHeader(header, objects, libraryOptions);

		allObjects.push(...objects.values());
		entries[library.name] = {
			objects: await writeAsset(
				`objects/${name}/${library.file}`,
				pack(toLinkerInput(board, library.file, objects)),
			),
			dependencies: used.slice(1).map((dependency) => dependency.name),
		};
	}

	const runtime = await sdk.readRuntime(allObjects);
	const version = await hashInputs(new Map(), options);
	return {
		board,
		version: version.slice(0, 16),
		architecture: fqbn.split(":")[1],
		headers: await writeAsset(`headers/${sdk.name}`, pack(sdk.headers)),
		core: await writeAsset(
			`objects/${name}/core`,
			pack(
				new Map([
					...addPrefix("objects", variant),
					...addPrefix("objects", toLinkerInput(board, "core", core)),
					...addPrefix("runtime", runtime.files),
				]),
			),
		),
		systemIncludes,
		includes,
		flags,
		remainder: await writeRemainder(name, sdk, runtime),
		libraries: entries,
	};
}

/** What no core or library of ours uses, but sketches and other libraries could */
async function writeRemainder(
	name: string,
	{ otherHeaders }: Sdk,
	{ otherArchives }: Runtime,
): Promise<BoardManifest["remainder"]> {
	if (!otherHeaders) return;

	const functions = [...otherArchives.values()]
		.flatMap(readArchive)
		.flatMap(({ data }) => readSymbols(data).defined);
	const names = [...otherHeaders.files.keys(), ...new Set(functions)];
	const index = new TextEncoder().encode(names.join("\n"));
	return {
		index: await writeAsset(
			`remainder/${name}/index`,
			pack(new Map([["index", index]])),
		),
		headers: await writeAsset(
			`remainder/${name}/headers`,
			pack(otherHeaders.files),
		),
		archives: await writeAsset(
			`remainder/${name}/archives`,
			pack(otherArchives),
		),
		includes: otherHeaders.includes,
	};
}

const lock = await lockLibraries();
const libraries = await loadLibraries(lock);
await rm(OUTPUT, { recursive: true, force: true });

const manifest: Manifest = { boards: {}, libraries: {} };
for (const { name, version, file, directory, headers } of libraries.values()) {
	manifest.libraries[name] = {
		version,
		headers: await writeAsset(`headers/libraries/${file}`, pack(headers)),
		include: directory.to,
	};
}
for (const fqbn of Object.keys(BOARDS)) {
	console.log(`\n${fqbn}`);
	manifest.boards[fqbn] = await buildBoard(fqbn, libraries);
}
await writeFile(
	path.join(OUTPUT, "manifest.json"),
	`${JSON.stringify(manifest, null, "\t")}\n`,
);

// Only now, so a library that doesn't compile leaves everything as it was
await rm(ASSETS, { recursive: true, force: true });
await rename(OUTPUT, ASSETS);
await saveLock(lock);
