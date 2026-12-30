import type { Files } from "./pack.ts";

/** cc1 is for plain C, only libraries have that */
export type ToolName = "cc1" | "cc1plus" | "lto1" | "as" | "ld" | "objcopy";

/** The generated JavaScript of a WebAssembly tool */
export type ToolFactory = (options: object) => Promise<{
	callMain(args: string[]): number;
	FS: {
		mkdirTree(path: string): void;
		writeFile(
			path: string,
			data: Uint8Array,
			options?: { canOwn: boolean },
		): void;
		readFile(path: string): Uint8Array;
	};
}>;

export interface Tool {
	create: ToolFactory;
	module: WebAssembly.Module;
}

export type LoadTool = (name: ToolName) => Promise<Tool>;

/** The sketch or library has a mistake in it, the message is what the compiler says about it */
export class CompileError extends Error {
	name = "CompileError";
}

/** Runs a tool with only the given files, and returns the file it makes */
export async function runTool(
	{ create, module }: Tool,
	args: string[],
	files: Files,
	output: string,
): Promise<Uint8Array> {
	const messages: string[] = [];
	// The tools expect a fresh process, so every run gets its own instance
	const { callMain, FS } = await create({
		instantiateWasm(
			imports: WebAssembly.Imports,
			done: (
				instance: WebAssembly.Instance,
				module: WebAssembly.Module,
			) => void,
		) {
			WebAssembly.instantiate(module, imports).then((instance) =>
				done(instance, module),
			);
			return {};
		},
		// Error messages start with this
		thisProgram: "compiler",
		stdin: () => null,
		print: (line: string) => messages.push(line),
		printErr: (line: string) => messages.push(line),
	});

	const directories = new Set(
		[...files.keys(), output].map((p) => p.slice(0, p.lastIndexOf("/"))),
	);
	for (const directory of directories) FS.mkdirTree(directory || "/");
	// Without copying: tools only read their inputs, and headers are a lot of files
	for (const [path, data] of files) FS.writeFile(path, data, { canOwn: true });

	const status = callMain(args);
	if (status !== 0) {
		throw new CompileError(messages.join("\n") || `Exited with ${status}`);
	}
	return FS.readFile(output);
}
