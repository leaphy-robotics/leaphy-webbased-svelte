import { writeArchive } from "./archive.ts";
import type { Board } from "./boards.ts";
import type { Files } from "./pack.ts";

export const HEADER = /\.(h|hh|hpp|hxx|inc|ipp|tpp)$/i;
export const SOURCE = /\.(c|cpp|cc|cxx|S)$/;

/** What a library has besides its code, compilers don't need these */
const NOT_CODE =
	/\.(md|txt|png|jpe?g|gif|svg|pdf|bmp|ico|html?|ino|pde|zip|ya?ml|json|properties)$/i;

const NOT_LIBRARY = /^(\.|(examples?|extras?|tests?|docs?)\/)/i;

/** The name of a library as a file name */
export const libraryFile = (name: string) => name.replace(/[^\w-]/g, "_");

/**
 * Picks the code of a library. That is all in src, or in the library itself for
 * older ones. Those have more than their code there.
 */
export function selectCode(paths: string[]): string[] {
	const hasSource = paths.some((path) => path.startsWith("src/"));
	return paths
		.filter((path) => !NOT_CODE.test(path))
		.filter((path) =>
			hasSource ? path.startsWith("src/") : !NOT_LIBRARY.test(path),
		)
		.sort();
}

/** Whether a file is compiled by itself, the others can only be included */
export function isCompiled(path: string): boolean {
	const directory = path.slice(0, path.lastIndexOf("/") + 1);
	return (
		SOURCE.test(path) &&
		(directory.startsWith("src/") || ["", "utility/"].includes(directory))
	);
}

/** Bundles objects the way the linker of this board needs them */
export function toLinkerInput(
	board: Board,
	name: string,
	objects: Files,
): Files {
	if (board.toolchain === "avr" || !objects.size) return objects;

	// A linker only takes what it needs from an archive
	const members = [...objects].map(([path, data]) => ({
		name: `${path.slice(path.lastIndexOf("/") + 1)}.o`,
		data,
	}));
	return new Map([[`/${name}.a`, writeArchive(members)]]);
}

const INCLUDE = /^[ \t]*#[ \t]*include[ \t]*[<"]([^>"\n]+)[>"]/gm;

/** Every name that these files include, also when that is only for other boards */
export function includedNames(files: Files): Set<string> {
	const names = new Set<string>();
	for (const data of files.values()) {
		const text = new TextDecoder("latin1").decode(data);
		for (const [, name] of text.matchAll(INCLUDE)) names.add(name);
	}
	return names;
}
