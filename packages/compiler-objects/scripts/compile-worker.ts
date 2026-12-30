/** Compiles a part of the sources of a library, see compileAll in build-libraries.ts */
import { parentPort, workerData } from "node:worker_threads";
import {
	type CompileOptions,
	compileSource,
	type Files,
} from "@leaphy-robotics/compiler/core";
import { toolLoader } from "@leaphy-robotics/compiler/node";

export type CompileJob = Omit<CompileOptions, "loadTool"> & { sources: Files };

const { sources, ...options }: CompileJob = workerData;
const loadTool = toolLoader(options.board.toolchain);
const objects: Files = new Map();
for (const [file, data] of sources) {
	try {
		objects.set(
			file,
			await compileSource(file, data, { ...options, loadTool }),
		);
	} catch (error) {
		throw new Error(`${file} doesn't compile:\n${(error as Error).message}`);
	}
}
parentPort?.postMessage(objects);
