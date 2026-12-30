import { existsSync } from "node:fs";
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import {
	type Files,
	HEADER,
	type Member,
	readArchive,
	readSymbols,
	runTool,
	type Symbols,
	writeArchive,
	type XtensaBoard,
} from "@leaphy-robotics/compiler/core";
import { toolLoader } from "@leaphy-robotics/compiler/node";
import {
	addPrefix,
	download,
	read,
	readFiles,
	type SourceDirectory,
} from "./files.ts";
import type { Sdk } from "./sdk.ts";

const RELEASES = "https://github.com/espressif/arduino-esp32/releases/download";

// The versions that PlatformIO uses on the compile server (espressif32@8.0.0)
const ARDUINO_CORE = {
	url: `${RELEASES}/3.3.12/esp32-core-3.3.12.tar.xz`,
	sha256: "37defcf84b9ec35668db8f8a9370dc0f232af6d5b4b502f847554cc0fbe2afe4",
};
const ESP_IDF = {
	url: `${RELEASES}/3.3.12/esp32s3-libs-3.3.12.zip`,
	sha256: "08f4e7292fee97dc011dc64e3c670a9a4e83a6b52a604c4b9b18ab2885cdd092",
};
// Only for the C and C++ library: the compiler in here is not used
const XTENSA_GCC = {
	url: "https://github.com/espressif/crosstool-NG/releases/download/esp-14.2.0_20260121/xtensa-esp-elf-14.2.0_20260121-x86_64-linux-gnu.tar.xz",
	sha256: "da31f36d79d4e99f24e55a90a71e65d5694714f16199960bf7885724b706a48c",
};
const GCC_VERSION = "14.2.0";
const MULTILIB = "esp32s3/no-rtti";

/** Those of the Arduino core that make sense on this board, without the likes of Matter */
const BUILT_IN_LIBRARIES = [
	"ArduinoOTA",
	"AsyncUDP",
	"BLE",
	"DNSServer",
	"EEPROM",
	"ESP_I2S",
	"ESP_NOW",
	"ESPmDNS",
	"FFat",
	"FS",
	"HTTPClient",
	"HTTPUpdate",
	"Hash",
	"LittleFS",
	"NetBIOS",
	"Network",
	"NetworkClientSecure",
	"Preferences",
	"SD",
	"SPI",
	"SPIFFS",
	"SimpleBLE",
	"Ticker",
	"USB",
	"Update",
	"WebServer",
	"WiFi",
	"Wire",
];

/** The part of the flags that matters for the result, the rest is about warnings */
const isUsefulFlag = (flag: string) => !/^-(W|g|std=)/.test(flag);

const splitFlags = (flags: string) =>
	flags
		.split(/\s+/)
		.filter(Boolean)
		.map((flag) => flag.replaceAll('\\"', '"'));

const INCLUDE = /^[ \t]*#[ \t]*include(?:_next)?[ \t]*[<"]([^>"\n]+)[>"]/gm;

/**
 * The SDK has thousands of headers. This finds the ones that can be reached from
 * these files, no matter what is defined.
 */
function reachableHeaders(
	start: Files,
	available: Files,
	directories: string[],
): Files {
	const reachable: Files = new Map();
	const queue = [...start];
	for (let next = queue.pop(); next; next = queue.pop()) {
		const [file, data] = next;
		const text = new TextDecoder("latin1").decode(data);
		for (const [, name] of text.matchAll(INCLUDE)) {
			for (const directory of [path.posix.dirname(file), ...directories]) {
				const header = path.posix.join(directory, name);
				const content = available.get(header);
				if (!content || reachable.has(header)) continue;
				reachable.set(header, content);
				queue.push([header, content]);
			}
		}
	}
	return reachable;
}

/** Sketches can use anything in these */
const STANDARD_LIBRARIES = ["libc.a", "libm.a", "libstdc++.a", "libgcc.a"];

/**
 * All objects in the archives that these need, directly or not. When several
 * define the same thing they are all kept, so the linker can make its own choice.
 */
function reachableMembers(
	archives: Map<string, Member[]>,
	needed: string[],
): Set<Member> {
	const providers = new Map<string, { member: Member; symbols: Symbols }[]>();
	for (const members of archives.values()) {
		for (const member of members) {
			const symbols = readSymbols(member.data);
			for (const name of symbols.defined) {
				const others = providers.get(name) ?? [];
				others.push({ member, symbols });
				providers.set(name, others);
			}
		}
	}

	const standard = STANDARD_LIBRARIES.flatMap(
		(name) => archives.get(name) ?? [],
	);
	const used = new Set(standard);
	const seen = new Set<string>();
	const queue = [
		...needed,
		...standard.flatMap(({ data }) => readSymbols(data).missing),
	];
	for (let name = queue.pop(); name !== undefined; name = queue.pop()) {
		if (seen.has(name)) continue;
		seen.add(name);
		for (const { member, symbols } of providers.get(name) ?? []) {
			if (used.has(member)) continue;
			used.add(member);
			queue.push(...symbols.missing);
		}
	}
	return used;
}

/**
 * Parts of the SDK that no library uses: smart home, AI models, cameras and modems.
 * They are big, and a normal build only links them to throw them away again.
 */
const UNUSED_ARCHIVE =
	/^-lespressif__(esp_matter|esp-dl|esp-sr|esp_video|esp_modem|esp-zigbee-lib|esp_rainmaker)$/;
const UNUSED_HEADER =
	/^\/sdk\/include\/espressif__(esp_matter|esp-dl|esp-sr|esp_video|esp_modem|esp-zigbee-lib|esp_rainmaker)\//;
const UNUSED_SYMBOL = /esp_matter|4chip11DeviceLayer/;

/** Turns flags for GCC into flags for the linker itself */
function linkerFlags(flags: string[]): string[] {
	const result: string[] = [];
	for (let i = 0; i < flags.length; i++) {
		const flag = flags[i];
		if (UNUSED_ARCHIVE.test(flag)) continue;
		if (flag === "-u" && UNUSED_SYMBOL.test(flags[i + 1])) i++;
		else if (flag === "-u" || flag === "-T") result.push(flag, flags[++i]);
		else if (flag.startsWith("-l")) result.push(flag);
		else if (flag.startsWith("-Wl,"))
			result.push(...flag.slice("-Wl,".length).split(","));
	}
	return result.filter(
		(flag) =>
			// These only print something
			!/^--(cref|warn-common|orphan-handling)/.test(flag) &&
			!UNUSED_SYMBOL.test(flag),
	);
}

/** The ESP32-S3. Give all sources that get compiled for it, to know which headers those need. */
export async function xtensaSdk(
	board: XtensaBoard,
	librarySources: Files,
): Promise<Sdk> {
	const [arduino, idf, gcc] = await Promise.all(
		[ARDUINO_CORE, ESP_IDF, XTENSA_GCC].map(download),
	);
	const readFlags = async (name: string) =>
		splitFlags(await readFile(path.join(idf, "flags", name), "utf8"));

	// Headers
	const internal = path.join(gcc, "lib/gcc/xtensa-esp-elf", GCC_VERSION);
	const libc = path.join(gcc, "xtensa-esp-elf/include");
	const cpp = `c++/${GCC_VERSION}`;
	const systemIncludes = [
		`/toolchain/include/${cpp}`,
		`/toolchain/include/${cpp}/xtensa-esp-elf/${MULTILIB}`,
		`/toolchain/include/${cpp}/backward`,
		"/toolchain/gcc/include",
		"/toolchain/gcc/include-fixed",
		"/toolchain/include",
	];
	const core: SourceDirectory = {
		from: path.join(arduino, "cores/esp32"),
		to: "/arduino/cores/esp32",
		recursive: true,
	};
	const builtInLibraries = BUILT_IN_LIBRARIES.map(
		(name): SourceDirectory => ({
			from: path.join(arduino, "libraries", name, "src"),
			// The core includes some files by this path
			to: `/arduino/libraries/${name}/src`,
			recursive: true,
		}),
	);
	const variant: SourceDirectory = {
		from: path.join(arduino, "variants", board.variant),
		to: `/arduino/variants/${board.variant}`,
		recursive: true,
	};
	const memoryIncludes = `/sdk/${board.memoryType}/include`;
	const sdkIncludes = (await readFlags("includes"))
		.filter((flag) => !flag.startsWith("-"))
		.map((directory) => `/sdk/include/${directory}`);
	const arduinoIncludes = [core, ...builtInLibraries, variant].map(
		({ to }) => to,
	);
	const arduinoFiles: Files = new Map();
	for (const { from, to } of [core, ...builtInLibraries, variant]) {
		for (const [file, data] of addPrefix(to, await readFiles(from, /./)))
			arduinoFiles.set(file, data);
	}
	const available: Files = new Map([
		...addPrefix(
			"/sdk/include",
			await readFiles(path.join(idf, "include"), HEADER),
		),
		...addPrefix(
			memoryIncludes,
			await readFiles(path.join(idf, board.memoryType, "include"), HEADER),
		),
		...addPrefix("/toolchain/include", await readFiles(libc, /./)),
		...addPrefix(
			"/toolchain/gcc/include",
			await readFiles(path.join(internal, "include"), HEADER),
		),
		...addPrefix(
			"/toolchain/gcc/include-fixed",
			await readFiles(path.join(internal, "include-fixed"), HEADER),
		),
		...[...arduinoFiles].filter(([file]) => HEADER.test(file)),
	]);
	const defines = await readFlags("defines");
	// Some headers are included by a name that is in a define
	const configHeaders = defines
		.map((define) => define.match(/="(.+\.h)"$/)?.[1])
		.filter((name) => name !== undefined)
		.map((name) => `#include <${name}>`);
	const standardHeaders = (
		await readdir(path.join(libc, cpp), { withFileTypes: true })
	)
		.filter((entry) => entry.isFile())
		.map(({ name }) => `#include <${name}>`);
	const start: Files = new Map([
		...arduinoFiles,
		...librarySources,
		[
			"/start.cpp",
			new TextEncoder().encode(
				[...configHeaders, ...standardHeaders].join("\n"),
			),
		],
	]);
	const directories = [
		...sdkIncludes,
		memoryIncludes,
		...arduinoIncludes,
		...systemIncludes,
	];
	const headers = reachableHeaders(start, available, directories);
	for (const [file, data] of available)
		if (file.startsWith("/arduino/")) headers.set(file, data);

	// A few hundred directories are not used at all, searching them takes time
	const files = [...headers.keys()];
	const isUsed = (directory: string) =>
		files.some((file) => file.startsWith(`${directory}/`));

	const allIncludes = [...sdkIncludes, memoryIncludes, ...arduinoIncludes];
	const others: Files = new Map(
		[...available].filter(
			([file]) => !headers.has(file) && !UNUSED_HEADER.test(file),
		),
	);

	// Flags
	const compilerFlags = async (name: string) => [
		...(await readFlags(name)).filter(isUsefulFlag),
		...defines,
	];
	const link = linkerFlags([
		...(await readFlags("ld_flags")),
		...(await readFlags("ld_libs")),
		...(await readFlags("ld_scripts")),
		// From platform.txt: prints where a crash was, and keeps track of Bluetooth memory
		"-Wl,--wrap=esp_panic_handler",
		"-Wl,--wrap=esp_bt_mem_release",
		"-Wl,--wrap=esp_bt_controller_mem_release",
		"-lnosys",
	]);
	const linkerScripts = link.filter((flag) => flag.endsWith(".ld"));

	const searchPath = [
		path.join(idf, "lib"),
		path.join(idf, "ld"),
		path.join(idf, board.memoryType),
		path.join(internal, MULTILIB),
		path.join(gcc, "xtensa-esp-elf/lib", MULTILIB),
	];
	const find = (name: string) =>
		searchPath.map((d) => path.join(d, name)).find((file) => existsSync(file));

	const flags = {
		c: ["-std=gnu17", "-Os", ...(await compilerFlags("c_flags"))],
		cpp: [
			"-std=gnu++2a",
			"-Os",
			"-Werror=return-type",
			...(await compilerFlags("cpp_flags")),
		],
		link,
	};

	return {
		name: "esp32",
		headers,
		systemIncludes,
		includes: allIncludes.filter(isUsed),
		otherHeaders: {
			files: others,
			includes: allIncludes.filter(
				(directory) => !UNUSED_HEADER.test(`${directory}/`),
			),
		},
		flags,
		core,
		// Here pin numbers are those of the chip, everywhere else those on the board
		coreDefines: ["ARDUINO_CORE_BUILD"],
		builtInLibraries,
		variant,

		async readRuntime(objects) {
			const runtime: Files = new Map();
			let scripts = "";
			for (const name of linkerScripts) {
				const file = find(name);
				if (!file) throw new Error(`${name} is not in the SDK`);
				runtime.set(name, await read(file));
				scripts += new TextDecoder().decode(runtime.get(name));
			}

			const archives = new Map<string, Member[]>();
			for (const flag of new Set(link.filter((f) => f.startsWith("-l")))) {
				const name = `lib${flag.slice(2)}.a`;
				const file = find(name);
				if (file) archives.set(name, readArchive(await read(file)));
			}
			const wrapped = link
				.filter((flag) => flag.startsWith("--wrap="))
				.map((flag) => flag.slice("--wrap=".length));
			const needed = [
				...objects.flatMap((object) => readSymbols(object).missing),
				...link.filter((_, i) => link[i - 1] === "-u"),
				...link
					.filter((flag) => flag.startsWith("--undefined="))
					.map((flag) => flag.slice("--undefined=".length)),
				...wrapped.map((name) => `__wrap_${name}`),
				...wrapped,
				// Anything a linker script mentions, like the function it starts with
				...(scripts.match(/[A-Za-z_]\w+/g) ?? []),
			];

			const objcopy = await toolLoader("xtensa")("objcopy");
			const strip = async (members: Member[]) =>
				runTool(
					objcopy,
					[
						"--strip-debug",
						"--enable-deterministic-archives",
						"/in.a",
						"/out.a",
					],
					new Map([["/in.a", writeArchive(members)]]),
					"/out.a",
				);
			const used = reachableMembers(archives, needed);
			const otherArchives: Files = new Map();
			for (const [name, members] of archives) {
				const isUsed = (member: Member) => used.has(member);
				const kept = members.filter(isUsed);
				const others = members.filter((member) => !isUsed(member));
				if (kept.length) runtime.set(name, await strip(kept));
				if (others.length) otherArchives.set(name, await strip(others));
			}
			// Only ask for the ones that are left
			flags.link = [...new Set(link.filter((f) => f.startsWith("-l")))]
				.filter((flag) => runtime.has(`lib${flag.slice(2)}.a`))
				.concat(link.filter((flag) => !flag.startsWith("-l")));
			return { files: runtime, otherArchives };
		},
	};
}
