import type { ToolchainName } from "./boards.ts";
import {
	compilerFor,
	compileSketch,
	compileSource,
	type Program,
} from "./compiler.ts";
import { InputLoader, type LibraryInput } from "./inputs.ts";
import type { BoardFiles } from "./manifest.ts";
import { once } from "./once.ts";
import { type Files, unpack } from "./pack.ts";
import type { LoadTool, Tool, ToolName } from "./tools.ts";

interface Target {
	/** With URLs instead of the names of assets */
	board: BoardFiles;
	libraries: LibraryInput[];
}

/** Everything that has to happen in a worker, because it takes long */
export type Request =
	/** Loads what is needed to compile, to do it faster or without a connection later */
	| ({ type: "load" } & Target)
	| ({ type: "compileSketch"; sketch: string } & Target)
	/** Starts with a library, the files of it get compiled by the next requests */
	| ({ type: "openLibrary"; sources: Files } & Target)
	| { type: "compileFile"; path: string };

/** A program for a sketch, an object for a file, and nothing for the others */
export type Result = Program | Uint8Array | undefined;

const SKETCH_TOOLS: Record<ToolchainName, ToolName[]> = {
	avr: ["cc1plus", "lto1", "as", "ld", "objcopy"],
	xtensa: ["cc1plus", "as", "ld"],
};

export type LoadToolOf = (
	toolchain: ToolchainName,
	name: ToolName,
) => Promise<Tool>;

export class RequestHandler {
	private library?: { inputs: InputLoader; sources: Files; loadTool: LoadTool };
	private loadFiles: (url: string) => Promise<Files>;
	private loadTool: LoadToolOf;

	constructor(
		loadAsset: (url: string) => Promise<Uint8Array>,
		loadTool: LoadToolOf,
	) {
		this.loadTool = loadTool;
		this.loadFiles = once(async (url) => unpack(await loadAsset(url)));
	}

	async handle(request: Request): Promise<Result> {
		if (request.type === "compileFile") return this.compileFile(request.path);

		const { board, libraries } = request;
		const { toolchain } = board.board;
		const inputs = new InputLoader(
			board,
			libraries,
			this.loadFiles,
			request.type !== "openLibrary",
		);
		const loadTool = (name: ToolName) => this.loadTool(toolchain, name);

		if (request.type === "openLibrary") {
			const { sources } = request;
			this.library = { inputs, sources, loadTool };
			const compilers = new Set([...sources.keys()].map(compilerFor));
			await Promise.all([
				inputs.load(),
				...[...compilers, "as" as const].map(loadTool),
			]);
			return;
		}
		await Promise.all([
			inputs.load(),
			...SKETCH_TOOLS[toolchain].map(loadTool),
		]);
		if (request.type === "compileSketch") {
			return inputs.run((options) =>
				compileSketch(request.sketch, { ...options, loadTool }),
			);
		}
	}

	private async compileFile(path: string): Promise<Uint8Array> {
		if (!this.library) throw new Error("There is no library open");
		const { inputs, sources, loadTool } = this.library;
		const source = sources.get(path);
		if (!source) throw new Error(`The library has no ${path}`);

		return inputs.run((options) =>
			compileSource(path, source, {
				...options,
				// Sources can include each other too
				headers: new Map([...options.headers, ...sources]),
				loadTool,
			}),
		);
	}
}
