import path from "node:path";
import {
	type AvrBoard,
	type Files,
	HEADER,
	runTool,
} from "@leaphy-robotics/compiler/core";
import { toolLoader, toolPath } from "@leaphy-robotics/compiler/node";
import {
	addPrefix,
	download,
	libraryDirectory,
	read,
	readDirectories,
	readFiles,
	type SourceDirectory,
} from "./files.ts";
import type { Runtime, Sdk } from "./sdk.ts";

// The versions that PlatformIO uses on the compile server (atmelavr@5.1.0)
const ARDUINO_CORE = {
	url: "https://downloads.arduino.cc/cores/staging/avr-1.8.6.tar.bz2",
	sha256: "ff1d17274b5a952f172074bd36c3924336baefded0232e10982f8999c2f7c3b6",
};
// Only for avr-libc and libgcc: the compiler in here is not used
const AVR_GCC = {
	url: "https://downloads.arduino.cc/tools/avr-gcc-7.3.0-atmel3.6.1-arduino7-x86_64-pc-linux-gnu.tar.bz2",
	sha256: "bd8c37f6952a2130ac9ee32c53f6a660feb79bee8353c8e289eb60fdcefed91e",
};
const BUILT_IN_LIBRARIES = ["EEPROM", "SoftwareSerial", "SPI", "Wire"];

const SYSTEM_INCLUDES = [
	"/toolchain/gcc/include",
	"/toolchain/gcc/include-fixed",
	"/toolchain/include",
];

/** The headers of the C library and GCC, without those of chips we don't use */
async function readToolchainHeaders(
	gcc: string,
	boards: AvrBoard[],
): Promise<Files> {
	const chips = boards.map(({ chipHeader }) => `avr/${chipHeader}`);
	// The one of the ATmega2560 includes another
	chips.push("avr/iom2560.h");
	const libc = await readFiles(path.join(gcc, "avr/include"), /./);
	for (const file of libc.keys()) {
		if (/^avr\/io.+\.h$/.test(file) && !chips.includes(file)) libc.delete(file);
	}
	const internal = path.join(gcc, "lib/gcc/avr/7.3.0");
	return new Map([
		...addPrefix("/toolchain/include", libc),
		...addPrefix(
			"/toolchain/gcc/include",
			await readFiles(path.join(internal, "include"), HEADER),
		),
		...addPrefix(
			"/toolchain/gcc/include-fixed",
			await readFiles(path.join(internal, "include-fixed"), HEADER),
		),
	]);
}

async function readRuntime(
	gcc: string,
	{ architecture, chip }: AvrBoard,
): Promise<Runtime> {
	const libc = path.join(gcc, "avr/lib", architecture);
	const files = [
		path.join(libc, `crt${chip}.o`),
		path.join(libc, `lib${chip}.a`),
		path.join(libc, "libc.a"),
		path.join(libc, "libm.a"),
		path.join(gcc, "lib/gcc/avr/7.3.0", architecture, "libgcc.a"),
	];

	const objcopy = await toolLoader("avr")("objcopy");
	const runtime: Files = new Map();
	for (const file of files) {
		const stripped = await runTool(
			objcopy,
			["--strip-debug", "--enable-deterministic-archives", "/in", "/out"],
			new Map([["/in", await read(file)]]),
			"/out",
		);
		runtime.set(path.basename(file), stripped);
	}
	const script = `${architecture}.xn`;
	runtime.set(script, await read(toolPath(`avr/${script}`)));
	return { files: runtime, otherArchives: new Map() };
}

/** Boards with an ATmega. All of them share their headers, so give those of every board. */
export async function avrSdk(
	board: AvrBoard,
	allBoards: AvrBoard[],
): Promise<Sdk> {
	const core = await download(ARDUINO_CORE);
	const gcc = await download(AVR_GCC);

	const coreDirectory: SourceDirectory = {
		from: path.join(core, "cores/arduino"),
		to: "/arduino/core",
		recursive: true,
	};
	const builtInLibraries = BUILT_IN_LIBRARIES.map((name) =>
		libraryDirectory(
			path.join(core, "libraries", name),
			`/arduino/libraries/${name}`,
		),
	);
	const directories = [coreDirectory, ...builtInLibraries];
	const variant = (name: string): SourceDirectory => ({
		from: path.join(core, "variants", name),
		to: `/arduino/variants/${name}`,
		recursive: true,
	});
	const variants = new Set(allBoards.map((other) => other.variant));

	return {
		name: "avr",
		headers: new Map([
			...(await readToolchainHeaders(gcc, allBoards)),
			...(await readDirectories(
				[...directories, ...[...variants].map(variant)],
				HEADER,
			)),
			// A header without an extension
			["/arduino/core/new", await read(path.join(core, "cores/arduino/new"))],
		]),
		systemIncludes: SYSTEM_INCLUDES,
		includes: [...directories.map(({ to }) => to), variant(board.variant).to],
		flags: { c: [], cpp: [], link: [] },
		core: coreDirectory,
		coreDefines: [],
		builtInLibraries,
		variant: variant(board.variant),
		readRuntime: () => readRuntime(gcc, board),
	};
}
