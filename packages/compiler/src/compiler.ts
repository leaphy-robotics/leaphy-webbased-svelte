import { avr } from "./avr.ts";
import type { Board, ToolchainName } from "./boards.ts";
import type { SdkFlags } from "./manifest.ts";
import type { Files } from "./pack.ts";
import { sketchToCpp } from "./sketch.ts";
import { type LoadTool, runTool } from "./tools.ts";
import { xtensa } from "./xtensa.ts";

// This does what the g++ command does: it can't run in a browser itself, since it
// starts the actual compiler, assembler and linker as separate processes. The flags
// are the ones of PlatformIO.

export type Language = "c" | "cpp";

/** What a programmer uploads, by file type: the same as the compile server returns */
export type Program = Record<string, string>;

export interface CompileOptions<B extends Board = Board> {
	board: B;
	loadTool: LoadTool;
	flags: SdkFlags;
	systemIncludes: string[];
	/** Directories with headers of the Arduino core and libraries */
	includes: string[];
	/** Everything that can be included */
	headers: Files;
}

export interface LinkOptions<B extends Board = Board> {
	board: B;
	loadTool: LoadTool;
	flags: SdkFlags;
	/** Objects of the libraries and the Arduino core, only those that are used get linked */
	objects: Uint8Array[];
	/** Startup code, archives and linker scripts, by their file name */
	runtime: Files;
}

/** What is different for every kind of processor */
export interface Toolchain<B extends Board = Board> {
	compilerFlags(board: B, language: Language, flags: SdkFlags): string[];
	assemblerFlags(board: B): string[];
	/** Links a compiled sketch, and turns it into what the board needs */
	link(sketch: Uint8Array, options: LinkOptions<B>): Promise<Program>;
}

export const TOOLCHAINS = { avr, xtensa } as Record<ToolchainName, Toolchain>;

/** Where to find headers, and what is defined for this board */
export function preprocessorFlags({
	board,
	includes,
	systemIncludes,
}: Pick<CompileOptions, "board" | "includes" | "systemIncludes">): string[] {
	return [
		"-nostdinc",
		...systemIncludes.flatMap((directory) => ["-isystem", directory]),
		...includes.flatMap((directory) => ["-I", directory]),
		...board.defines.map((define) => `-D${define}`),
	];
}

const getLanguage = (path: string): Language =>
	/\.[cS]$/.test(path) ? "c" : "cpp";

/** The tool that compiles this file, assembly goes through the one of C first */
export const compilerFor = (path: string) =>
	getLanguage(path) === "c" ? "cc1" : "cc1plus";

/** Compiles one source file to an object */
export async function compileSource(
	path: string,
	source: Uint8Array,
	options: CompileOptions,
): Promise<Uint8Array> {
	const { board, loadTool, headers, flags } = options;
	const isAssembly = path.endsWith(".S");
	const toolchain = TOOLCHAINS[board.toolchain];

	const assembly = await runTool(
		await loadTool(compilerFor(path)),
		[
			...(isAssembly ? ["-E", "-lang-asm", "-D__ASSEMBLER__"] : []),
			"-quiet",
			...toolchain.compilerFlags(board, getLanguage(path), flags),
			...preprocessorFlags(options),
			"-ffunction-sections",
			"-fdata-sections",
			// Makes the result the same every time, normally this is random
			`-frandom-seed=${path}`,
			path,
			"-o",
			"/out.s",
		],
		new Map([...headers, [path, source]]),
		"/out.s",
	);
	return assemble(assembly, options);
}

export async function assemble(
	assembly: Uint8Array,
	{ board, loadTool }: Pick<CompileOptions, "board" | "loadTool">,
): Promise<Uint8Array> {
	const flags = TOOLCHAINS[board.toolchain].assemblerFlags(board);
	return runTool(
		await loadTool("as"),
		[...flags, "-o", "/out.o", "/in.s"],
		new Map([["/in.s", assembly]]),
		"/out.o",
	);
}

/** Compiles a sketch to a program that can be uploaded */
export async function compileSketch(
	sketch: string,
	options: CompileOptions & LinkOptions,
): Promise<Program> {
	const source = new TextEncoder().encode(sketchToCpp(sketch));
	const object = await compileSource("/sketch.cpp", source, options);
	return TOOLCHAINS[options.board.toolchain].link(object, options);
}
