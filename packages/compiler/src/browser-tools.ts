/// <reference path="./tool-scripts.d.ts" />
import type { ToolchainName } from "./boards.ts";
import { fetchAsset } from "./fetch-asset.ts";
import { once } from "./once.ts";
import type { Tool, ToolFactory, ToolName } from "./tools.ts";

interface ToolFiles {
	/** Generated, so its type is not the right one */
	script: () => Promise<{ default: unknown }>;
	wasm: URL;
}

// Written out in full, because that is how bundlers find the files of a package.
// Building libraries also needs a tool for the ESP32 that browsers don't use: objcopy.
const TOOLS: Record<ToolchainName, Partial<Record<ToolName, ToolFiles>>> = {
	avr: {
		cc1: {
			script: () => import("../tools/avr/cc1.mjs"),
			wasm: new URL("../tools/avr/cc1.bin", import.meta.url),
		},
		cc1plus: {
			script: () => import("../tools/avr/cc1plus.mjs"),
			wasm: new URL("../tools/avr/cc1plus.bin", import.meta.url),
		},
		lto1: {
			script: () => import("../tools/avr/lto1.mjs"),
			wasm: new URL("../tools/avr/lto1.bin", import.meta.url),
		},
		as: {
			script: () => import("../tools/avr/as.mjs"),
			wasm: new URL("../tools/avr/as.bin", import.meta.url),
		},
		ld: {
			script: () => import("../tools/avr/ld.mjs"),
			wasm: new URL("../tools/avr/ld.bin", import.meta.url),
		},
		objcopy: {
			script: () => import("../tools/avr/objcopy.mjs"),
			wasm: new URL("../tools/avr/objcopy.bin", import.meta.url),
		},
	},
	xtensa: {
		cc1: {
			script: () => import("../tools/xtensa/cc1.mjs"),
			wasm: new URL("../tools/xtensa/cc1.bin", import.meta.url),
		},
		cc1plus: {
			script: () => import("../tools/xtensa/cc1plus.mjs"),
			wasm: new URL("../tools/xtensa/cc1plus.bin", import.meta.url),
		},
		as: {
			script: () => import("../tools/xtensa/as.mjs"),
			wasm: new URL("../tools/xtensa/as.bin", import.meta.url),
		},
		ld: {
			script: () => import("../tools/xtensa/ld.mjs"),
			wasm: new URL("../tools/xtensa/ld.bin", import.meta.url),
		},
	},
};

const load = once(async (key): Promise<Tool> => {
	const [toolchain, name] = key.split("/") as [ToolchainName, ToolName];
	const files = TOOLS[toolchain][name];
	if (!files) throw new Error(`There is no ${key}`);

	const [script, wasm] = await Promise.all([
		files.script(),
		fetchAsset(files.wasm.href),
	]);
	return {
		create: script.default as ToolFactory,
		module: await WebAssembly.compile(wasm as Uint8Array<ArrayBuffer>),
	};
});

export const loadTool = (toolchain: ToolchainName, name: ToolName) =>
	load(`${toolchain}/${name}`);
