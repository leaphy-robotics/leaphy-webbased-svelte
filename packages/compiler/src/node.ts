/** The same compiler for Node: to build objects, and to use in tests */
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { gunzipSync } from "node:zlib";
import {
	ArduinoCompiler,
	type CompilerOptions,
	type Runner,
} from "./arduino-compiler.ts";
import type { ToolchainName } from "./boards.ts";
import { RequestHandler } from "./handler.ts";
import { once } from "./once.ts";
import { MemoryStore } from "./store.ts";
import type { LoadTool, Tool, ToolName } from "./tools.ts";

const TOOLS = new URL("../tools/", import.meta.url);

/** The path of something in tools/, like avr/avr5.xn */
export const toolPath = (file: string) => fileURLToPath(new URL(file, TOOLS));

async function readAsset(file: string | URL): Promise<Uint8Array> {
	return new Uint8Array(gunzipSync(await readFile(file)));
}

/** The WebAssembly of a tool */
export const readTool = (toolchain: ToolchainName, name: ToolName) =>
	readAsset(new URL(`${toolchain}/${name}.bin`, TOOLS));

const load = once(async (key): Promise<Tool> => {
	const [toolchain, name] = key.split("/") as [ToolchainName, ToolName];
	const script = new URL(`${key}.mjs`, TOOLS).href;
	return {
		create: (await import(/* @vite-ignore */ script)).default,
		module: await WebAssembly.compile(
			(await readTool(toolchain, name)) as Uint8Array<ArrayBuffer>,
		),
	};
});

export const toolLoader =
	(toolchain: ToolchainName): LoadTool =>
	(name) =>
		load(`${toolchain}/${name}`);

/** Runs requests right here. Give it a set of objects with paths instead of URLs. */
class LocalRunner implements Runner {
	private handler = new RequestHandler(readAsset, (toolchain, name) =>
		load(`${toolchain}/${name}`),
	);
	send: Runner["send"] = (request) => this.handler.handle(request);
	stop() {}
}

export const createCompiler = (
	options: Pick<CompilerOptions, "objects"> & Partial<CompilerOptions>,
) =>
	new ArduinoCompiler({
		store: new MemoryStore(),
		createRunner: () => new LocalRunner(),
		threads: 1,
		...options,
	});
