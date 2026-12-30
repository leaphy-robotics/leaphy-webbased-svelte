import type { Board } from "./boards.ts";

/** Flags that come with the SDK of a board */
export interface SdkFlags {
	c: string[];
	cpp: string[];
	link: string[];
}

/** Files that hardly any program needs, only loaded for the ones that do */
export interface SdkRemainder {
	/** Asset with the names of what is in here, to know whether loading it helps */
	index: string;
	headers: string;
	archives: string;
	/** Include directories, when these headers are there too */
	includes: string[];
}

/** What is needed to compile for a board. Assets are names in the manifest, and URLs after that. */
export interface BoardFiles {
	board: Board;
	/** Asset with the headers of the Arduino core, shared by boards with the same one */
	headers: string;
	/** Asset with the compiled Arduino core and what else has to be linked */
	core: string;
	/** Include directories of the C and C++ library */
	systemIncludes: string[];
	/** Include directories of the Arduino core and its libraries */
	includes: string[];
	flags: SdkFlags;
	remainder?: SdkRemainder;
}

export interface BoardManifest extends BoardFiles {
	/** Changes when compiled libraries of an earlier version can't be used anymore */
	version: string;
	/** What the library index calls it, like avr */
	architecture: string;
	/** By the name in the library index, only those that work on this board */
	libraries: Record<
		string,
		{
			/** Asset with the compiled library */
			objects: string;
			dependencies: string[];
		}
	>;
}

/** Describes a set of compiled cores and libraries */
export interface Manifest {
	/** By FQBN, like arduino:avr:nano */
	boards: Record<string, BoardManifest>;
	libraries: Record<
		string,
		{
			version: string;
			/** Asset with its headers */
			headers: string;
			include: string;
		}
	>;
}
