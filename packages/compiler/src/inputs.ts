import type { CompileOptions, LinkOptions } from "./compiler.ts";
import type { BoardFiles, SdkRemainder } from "./manifest.ts";
import type { Files } from "./pack.ts";
import { CompileError } from "./tools.ts";

/** A compiled library, with its files or the URLs of assets with them */
export interface LibraryInput {
	/** Directory of its headers */
	include: string;
	headers: string | Files;
	objects: string | Files;
}

/** Where the archives of the remainder are in the runtime files, others have the same name */
export const REMAINDER = "remainder";

export type LoadFiles = (url: string) => Promise<Files>;

export type Inputs = Omit<CompileOptions & LinkOptions, "loadTool">;

/** The files in a packed asset that start with this directory, without it */
function filesIn(files: Files, directory: string): [string, Uint8Array][] {
	return [...files]
		.filter(([path]) => path.startsWith(`${directory}/`))
		.map(([path, data]) => [path.slice(directory.length + 1), data]);
}

async function loadInputs(
	board: BoardFiles,
	libraries: LibraryInput[],
	loadFiles: LoadFiles,
	remainder: SdkRemainder | undefined,
	forLinking: boolean,
): Promise<Inputs> {
	const load = async (files: string | Files): Promise<Files> =>
		typeof files === "string" ? loadFiles(files) : files;
	const loadObjects = async (files?: string | Files): Promise<Files> =>
		files && forLinking ? load(files) : new Map();
	const [core, headers, moreHeaders, archives, libraryHeaders, objects] =
		await Promise.all([
			loadObjects(board.core),
			load(board.headers),
			remainder ? load(remainder.headers) : new Map(),
			loadObjects(remainder?.archives),
			Promise.all(libraries.map((library) => load(library.headers))),
			Promise.all(libraries.map((library) => loadObjects(library.objects))),
		]);

	return {
		board: board.board,
		flags: board.flags,
		systemIncludes: board.systemIncludes,
		// Libraries go first, those can replace a part of the core
		includes: [
			...libraries.map(({ include }) => include),
			...(remainder ?? board).includes,
		],
		headers: new Map(
			[headers, moreHeaders, ...libraryHeaders].flatMap((f) => [...f]),
		),
		objects: [
			...objects.flatMap((files) => [...files.values()]),
			...filesIn(core, "objects").map(([, data]) => data),
		],
		runtime: new Map([
			...filesIn(core, "runtime"),
			...[...archives].map(([name, data]): [string, Uint8Array] => [
				`${REMAINDER}/${name}`,
				data,
			]),
		]),
	};
}

/** The headers and functions that are missing according to the compiler or linker */
function findMissing(message: string): string[] {
	return [
		...message.matchAll(/fatal error: (.+?): No such file or directory/g),
		...message.matchAll(/undefined reference to `(.+?)'/g),
	].map(([, name]) => name);
}

/** Loads everything to compile for a board with some libraries */
export class InputLoader {
	private needsRemainder = false;

	private board: BoardFiles;
	private libraries: LibraryInput[];
	private loadFiles: LoadFiles;
	private forLinking: boolean;

	/** Only the headers are loaded when it is not for linking, to compile a library */
	constructor(
		board: BoardFiles,
		libraries: LibraryInput[],
		loadFiles: LoadFiles,
		forLinking = true,
	) {
		this.board = board;
		this.libraries = libraries;
		this.loadFiles = loadFiles;
		this.forLinking = forLinking;
	}

	load(): Promise<Inputs> {
		const remainder = this.needsRemainder ? this.board.remainder : undefined;
		return loadInputs(
			this.board,
			this.libraries,
			this.loadFiles,
			remainder,
			this.forLinking,
		);
	}

	/** Compiles something. If that needs the rest of the SDK, it is loaded to try again. */
	async run<T>(compile: (inputs: Inputs) => Promise<T>): Promise<T> {
		try {
			return await compile(await this.load());
		} catch (error) {
			if (!(await this.isInRemainder(error))) throw error;
			this.needsRemainder = true;
			return compile(await this.load());
		}
	}

	private async isInRemainder(error: unknown): Promise<boolean> {
		const { remainder } = this.board;
		if (!remainder || this.needsRemainder || !(error instanceof CompileError))
			return false;
		const missing = findMissing(error.message);
		if (!missing.length) return false;

		const [index] = (await this.loadFiles(remainder.index)).values();
		const names = `\n${new TextDecoder().decode(index)}\n`;
		// Headers are in there with their whole path
		return missing.some(
			(name) => names.includes(`/${name}\n`) || names.includes(`\n${name}\n`),
		);
	}
}
