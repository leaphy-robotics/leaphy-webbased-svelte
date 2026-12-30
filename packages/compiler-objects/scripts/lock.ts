import { readFile, writeFile } from "node:fs/promises";
import {
	LibraryIndex,
	type LibraryRelease,
	supports,
	type ToolchainName,
} from "@leaphy-robotics/compiler/core";
import { Dependencies } from "../../blocks/src/generators/arduino/dependencies.ts";

export interface LockedLibrary {
	name: string;
	version: string;
	url: string;
	sha256: string;
	toolchains: ToolchainName[];
	dependencies: string[];
}

const LOCK = new URL("../libraries.lock.json", import.meta.url);

/** These say that they work on every board, but are too big for an AVR one */
const ESP32_ONLY = ["SparkFun VL53L5CX Arduino Library"];

/** Says that it works on every board, but the ESP32 has its own version in the core */
const AVR_ONLY = ["SD"];

/** Doesn't compile with the current ESP32 core, only projects with an old model use it */
const IGNORED = ["TensorFlowLite_ESP32"];

/** Newer versions of these don't work with the libraries that need them */
const DEPENDENCY_VERSIONS: Record<string, string> = {
	ArduinoJson: "7.4.3",
	TaskScheduler: "3.8.5",
};

/** Libraries that have another name in the index than in the blocks */
const INDEX_NAMES: Record<string, string> = { painlessMesh: "Painless Mesh" };

/** What libraries need, but don't mention in the index */
const EXTRA_DEPENDENCIES: Record<string, string[]> = {
	painlessMesh: ["AsyncTCP"],
};

/** Not in the library index, at least not this version */
const OTHER_LIBRARIES: LockedLibrary[] = [
	{
		name: "AsyncTCP",
		version: "3.3.2",
		url: "https://codeload.github.com/mathieucarbou/AsyncTCP/tar.gz/refs/tags/v3.3.2",
		sha256: "ffe68a81510fa43e9ad33197a30c7ef52e81fba435a3afecac2b5598607140cd",
		toolchains: ["xtensa"],
		dependencies: [],
	},
	{
		// Only in the registry of PlatformIO, which has to be installed to download it
		name: "TeachableAudio",
		version: "1.0.1",
		url: "platformio:leaphy/TeachableAudio@1.0.1",
		sha256: "",
		toolchains: ["xtensa"],
		dependencies: [],
	},
];

function supportedToolchains(library: LibraryRelease): ToolchainName[] {
	const { name } = library;
	const onAvr = supports(library, "avr") && !ESP32_ONLY.includes(name);
	const onEsp32 = supports(library, "esp32") && !AVR_ONLY.includes(name);
	return [
		...(onAvr ? (["avr"] as const) : []),
		...(onEsp32 ? (["xtensa"] as const) : []),
	];
}

const matches = (version: string, wanted?: string) =>
	!wanted || `${version}.`.startsWith(`${wanted}.`);

/**
 * The libraries that blocks use, and what those need. Versions that are locked stay
 * the same, unless the blocks ask for another one.
 */
export async function lockLibraries(): Promise<LockedLibrary[]> {
	const current: LockedLibrary[] = JSON.parse(await readFile(LOCK, "utf8"));
	const available = new Map(
		[...current, ...OTHER_LIBRARIES].map((library) => [library.name, library]),
	);
	let index: LibraryIndex | undefined;

	async function find(
		name: string,
		version?: string,
	): Promise<LockedLibrary | undefined> {
		const existing = available.get(name);
		if (existing && matches(existing.version, version)) return existing;

		index ??= await LibraryIndex.download();
		const release = index.find(INDEX_NAMES[name] ?? name, version);
		if (!release) return;
		console.log(`${name}: ${existing?.version ?? "new"} -> ${release.version}`);
		return {
			name,
			version: release.version,
			url: release.url,
			sha256: release.checksum.replace("SHA-256:", ""),
			toolchains: supportedToolchains(release),
			dependencies: [
				...(release.dependencies ?? []).map((dependency) => dependency.name),
				...(EXTRA_DEPENDENCIES[name] ?? []),
			],
		};
	}

	const locked = new Map<string, LockedLibrary>();
	const queue = Object.values(Dependencies).map(
		(specification): [string, string?] => {
			// Name@version, or https://github.com/owner/name#version
			const [name, version] =
				specification.split("/").at(-1)?.split(/[@#]/) ?? [];
			return [name, version];
		},
	);
	for (let next = queue.shift(); next; next = queue.shift()) {
		const [name, version] = next;
		// What blocks ask for is first in the queue, so that version is used
		if (locked.has(name) || IGNORED.includes(name)) continue;

		const library = await find(name, version);
		if (!library) throw new Error(`${name}@${version} does not exist`);
		if (!library.toolchains.length) continue;
		locked.set(name, library);
		queue.push(
			...library.dependencies.map((dependency): [string, string?] => [
				dependency,
				DEPENDENCY_VERSIONS[dependency],
			]),
		);
	}

	return [...locked.values()]
		.map((library) => ({
			...library,
			dependencies: library.dependencies.filter((name) => locked.has(name)),
		}))
		.sort((a, b) => a.name.localeCompare(b.name, "en"));
}

export async function saveLock(libraries: LockedLibrary[]) {
	await writeFile(LOCK, `${JSON.stringify(libraries, null, "\t")}\n`);
}
