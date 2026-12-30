import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync } from "node:fs";
import {
	mkdir,
	readdir,
	readFile,
	rename,
	rm,
	writeFile,
} from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import type { Files } from "@leaphy-robotics/compiler/core";

/** Downloads and compiled libraries, can be deleted at any time */
export const CACHE = fileURLToPath(new URL("../.cache", import.meta.url));

export interface Download {
	url: string;
	sha256: string;
}

/** For libraries in the registry of PlatformIO, that only allows downloads by PlatformIO */
async function downloadWithPlatformio(url: string): Promise<string> {
	const library = url.slice("platformio:".length);
	const [, name] = library.split(/[/@]/);
	const directory = path.join(CACHE, library.replace(/\W/g, "_"));
	if (!existsSync(directory)) {
		const storage = `${directory}.tmp`;
		await rm(storage, { recursive: true, force: true });
		await mkdir(storage, { recursive: true });
		execFileSync("pio", [
			"pkg",
			"install",
			"--global",
			"--storage-dir",
			storage,
			"--library",
			library,
		]);
		await rename(storage, directory);
	}
	return path.join(directory, name);
}

/** Downloads and unpacks an archive (once), and returns the directory that is in there */
export async function download({ url, sha256 }: Download): Promise<string> {
	if (url.startsWith("platformio:")) return downloadWithPlatformio(url);

	const directory = path.join(CACHE, sha256);
	if (!existsSync(directory)) {
		const response = await fetch(url);
		if (!response.ok) throw new Error(`${url}: ${response.status}`);
		const data = Buffer.from(await response.arrayBuffer());
		const actual = createHash("sha256").update(data).digest("hex");
		if (actual !== sha256) throw new Error(`${url} has changed: ${actual}`);

		const unpacked = `${directory}.tmp`;
		const archive = `${directory}.download`;
		await rm(unpacked, { recursive: true, force: true });
		await mkdir(unpacked, { recursive: true });
		await writeFile(archive, data);
		if (url.endsWith(".zip")) {
			execFileSync("unzip", ["-q", archive, "-d", unpacked]);
		} else {
			execFileSync("tar", ["xf", archive, "-C", unpacked]);
		}
		await rm(archive);
		await rename(unpacked, directory);
	}
	const content = (await readdir(directory)).filter(
		(name) => name !== "__MACOSX",
	);
	// Most archives have one directory with everything in it
	return content.length === 1 ? path.join(directory, content[0]) : directory;
}

export async function read(file: string): Promise<Uint8Array> {
	return new Uint8Array(await readFile(file));
}

/** Reads the files that match, with their path from the directory */
export async function readFiles(
	directory: string,
	match: RegExp,
	recursive = true,
): Promise<Files> {
	const entries = await readdir(directory, { recursive, withFileTypes: true });
	const paths = entries
		.filter((entry) => entry.isFile() && match.test(entry.name))
		.map((entry) =>
			path.relative(directory, path.join(entry.parentPath, entry.name)),
		)
		.sort();
	return new Map(
		await Promise.all(
			paths.map(
				async (file): Promise<[string, Uint8Array]> => [
					file,
					await read(path.join(directory, file)),
				],
			),
		),
	);
}

export function addPrefix(prefix: string, files: Files): Files {
	return new Map([...files].map(([file, data]) => [`${prefix}/${file}`, data]));
}

export interface SourceDirectory {
	/** Where it is on this computer */
	from: string;
	/** Where the compiler sees it */
	to: string;
	recursive: boolean;
}

/** Libraries have everything in src, older ones in the root and in utility */
export function libraryDirectory(root: string, to: string): SourceDirectory {
	const source = path.join(root, "src");
	return existsSync(source)
		? { from: source, to, recursive: true }
		: { from: root, to, recursive: false };
}

export async function readDirectory(
	{ from, to, recursive }: SourceDirectory,
	match: RegExp,
): Promise<Files> {
	const files = addPrefix(to, await readFiles(from, match, recursive));
	const utility = path.join(from, "utility");
	if (!recursive && existsSync(utility)) {
		const more = addPrefix(`${to}/utility`, await readFiles(utility, match));
		for (const [file, data] of more) files.set(file, data);
	}
	return files;
}

export async function readDirectories(
	directories: SourceDirectory[],
	match: RegExp,
): Promise<Files> {
	const all = await Promise.all(
		directories.map((d) => readDirectory(d, match)),
	);
	return new Map(all.flatMap((files) => [...files]));
}
