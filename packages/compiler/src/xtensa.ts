import type { XtensaBoard } from "./boards.ts";
import type { Toolchain } from "./compiler.ts";
import { firmwareImage } from "./firmware.ts";
import { REMAINDER } from "./inputs.ts";
import { checkSize } from "./objects.ts";
import { runTool } from "./tools.ts";

function toBase64(data: Uint8Array): string {
	let binary = "";
	const CHUNK = 0x8000;
	for (let i = 0; i < data.length; i += CHUNK)
		binary += String.fromCharCode(...data.subarray(i, i + CHUNK));
	return btoa(binary);
}

/** Compiles for the ESP32-S3: that chip is built into this toolchain */
export const xtensa: Toolchain<XtensaBoard> = {
	compilerFlags: (_, language, flags) => flags[language],

	assemblerFlags: () => ["--traditional-format", "--longcalls"],

	async link(sketch, { board, loadTool, objects, runtime, flags }) {
		// The linker has to see these in this order: the first one that defines something wins
		const program = [sketch, ...objects].map(
			(data, i): [string, Uint8Array] => [
				`/link/${i}${isArchive(data) ? ".a" : ".o"}`,
				data,
			],
		);
		const elf = await runTool(
			await loadTool("ld"),
			[
				"-o",
				"/out.elf",
				"-L/runtime",
				...program.map(([path]) => path).filter((p) => p.endsWith(".o")),
				"--start-group",
				...program.map(([path]) => path).filter((p) => p.endsWith(".a")),
				...flags.link,
				// Linker scripts know archives by their name, so these keep it
				...[...runtime.keys()]
					.filter((name) => name.startsWith(`${REMAINDER}/`))
					.map((name) => `/runtime/${name}`),
				"--end-group",
			],
			new Map([
				...program,
				...[...runtime].map(([name, data]): [string, Uint8Array] => [
					`/runtime/${name}`,
					data,
				]),
			]),
			"/out.elf",
		);
		const image = await firmwareImage(elf);
		// The linker already checks the memory
		checkSize({ flash: image.length, ram: 0 }, board);
		return { sketch: toBase64(image) };
	},
};

const isArchive = (data: Uint8Array) =>
	new TextDecoder().decode(data.subarray(0, 7)) === "!<arch>";
