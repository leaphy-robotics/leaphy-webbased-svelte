import type { Files, SdkFlags } from "@leaphy-robotics/compiler/core";
import type { SourceDirectory } from "./files.ts";

export interface Runtime {
	/** Startup code, archives and linker scripts */
	files: Files;
	/** Archives with what these objects don't use */
	otherArchives: Files;
}

/** Everything a board needs besides the compiled Arduino core and libraries */
export interface Sdk {
	/** Name of the asset with the headers, boards with the same name share it */
	name: string;
	/** Headers of the Arduino core, and of the C and C++ library */
	headers: Files;
	systemIncludes: string[];
	includes: string[];
	flags: SdkFlags;
	core: SourceDirectory;
	/** Only defined for the core itself and the variant */
	coreDefines: string[];
	/** Libraries that come with the core: always there, the linker picks what is used */
	builtInLibraries: SourceDirectory[];
	/** The part of the core for this board */
	variant: SourceDirectory;
	/** Headers that the core and our libraries don't use, and the include directories with those */
	otherHeaders?: { files: Files; includes: string[] };
	/** Gets the objects that will be linked with it, to know what those need */
	readRuntime(objects: Uint8Array[]): Promise<Runtime>;
}
