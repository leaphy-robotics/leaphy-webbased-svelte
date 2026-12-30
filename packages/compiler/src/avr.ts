import type { AvrBoard } from "./boards.ts";
import { assemble, type LinkOptions, type Toolchain } from "./compiler.ts";
import {
	checkSize,
	isLto,
	programSize,
	readSymbols,
	selectObjects,
} from "./objects.ts";
import { runTool } from "./tools.ts";

const LANGUAGE_FLAGS = {
	c: ["-std=gnu11"],
	cpp: [
		"-std=gnu++11",
		"-fpermissive",
		"-fno-exceptions",
		"-fno-rtti",
		"-fno-enforce-eh-specs",
		"-fno-threadsafe-statics",
	],
};

const machineFlags = ({ flashSegments, architecture }: AvrBoard) => [
	`-mn-flash=${flashSegments}`,
	"-mno-skip-bug",
	`-mmcu=${architecture}`,
];

/** Optimizes everything together, which makes programs a lot smaller */
async function optimize(
	objects: Uint8Array[],
	{ board, loadTool }: LinkOptions<AvrBoard>,
): Promise<Uint8Array> {
	const files = new Map(objects.map((data, i) => [`/lto/${i}.o`, data]));
	const assembly = await runTool(
		await loadTool("lto1"),
		[
			"-quiet",
			...machineFlags(board),
			"-Os",
			"-fno-exceptions",
			"-flto-partition=none",
			"-fwhole-program",
			...files.keys(),
			"-o",
			"/out.s",
		],
		files,
		"/out.s",
	);
	return assemble(assembly, { board, loadTool });
}

export const avr: Toolchain<AvrBoard> = {
	compilerFlags: (board, language) => [
		...machineFlags(board),
		...LANGUAGE_FLAGS[language],
		"-Os",
		"-flto",
		"-fno-fat-lto-objects",
	],

	assemblerFlags: ({ architecture }) => [
		`-mmcu=${architecture}`,
		"-mno-skip-bug",
	],

	async link(sketch, options) {
		const { board, loadTool, objects, runtime } = options;
		const used = selectObjects(
			[readSymbols(sketch)],
			objects.map((data) => ({ data, symbols: readSymbols(data) })),
		).map(({ data }) => data);

		const program = [
			await optimize([sketch, ...used.filter(isLto)], options),
			...used.filter((data) => !isLto(data)),
		].map((data, i): [string, Uint8Array] => [`/link/${i}.o`, data]);

		const elf = await runTool(
			await loadTool("ld"),
			[
				`-m${board.architecture}`,
				`-T/runtime/${board.architecture}.xn`,
				`-Tdata=${board.dataStart}`,
				"--gc-sections",
				"-o",
				"/out.elf",
				`/runtime/crt${board.chip}.o`,
				...program.map(([path]) => path),
				"-L/runtime",
				"--start-group",
				"-lgcc",
				"-lm",
				"-lc",
				`-l${board.chip}`,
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
		checkSize(programSize(elf), board);

		const hex = await runTool(
			await loadTool("objcopy"),
			["-O", "ihex", "-R", ".eeprom", "/in.elf", "/out.hex"],
			new Map([["/in.elf", elf]]),
			"/out.hex",
		);
		return { hex: new TextDecoder().decode(hex) };
	},
};
