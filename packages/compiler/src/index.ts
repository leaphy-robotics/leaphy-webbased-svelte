/** The compiler for browsers */
import {
	ArduinoCompiler,
	type CompilerOptions,
	type ObjectSet,
} from "./arduino-compiler.ts";
import { BrowserStore } from "./store.ts";
import { WorkerRunner } from "./worker-runner.ts";

export type { ObjectSet, OnProgress, Target } from "./arduino-compiler.ts";
export type { Program } from "./compiler.ts";
export { LibraryIndex, type LibraryRelease } from "./library-index.ts";
export type { Manifest } from "./manifest.ts";
export { CompileError } from "./tools.ts";
export type { ArduinoCompiler };

/** Every thread needs its own memory, and laptops at schools don't have a lot of it */
const MAX_THREADS = 4;

/** Makes a compiler that works in the background, and keeps libraries in IndexedDB */
export function createCompiler(
	objects: ObjectSet,
	options: Pick<CompilerOptions, "getIndex"> = {},
): ArduinoCompiler {
	return new ArduinoCompiler({
		objects,
		store: new BrowserStore(),
		createRunner: () => new WorkerRunner(),
		threads: Math.min(
			MAX_THREADS,
			Math.ceil((navigator.hardwareConcurrency || 2) / 2),
		),
		...options,
	});
}
