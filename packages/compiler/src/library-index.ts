import { compareVersions, satisfies } from "./versions.ts";

const INDEX = "https://downloads.arduino.cc/libraries/library_index.json";

export interface LibraryDependency {
	name: string;
	/** Like >=1.2.0, any version is fine without it */
	version?: string;
}

export interface LibraryRelease {
	name: string;
	version: string;
	author: string;
	paragraph?: string;
	url: string;
	/** Like SHA-256:… */
	checksum: string;
	/** Like avr, or * for all of them */
	architectures: string[];
	dependencies?: LibraryDependency[];
}

/** All libraries that the Arduino IDE can install */
export class LibraryIndex {
	/** By name, the newest one first */
	readonly releases = new Map<string, LibraryRelease[]>();

	constructor(releases: LibraryRelease[]) {
		for (const release of releases) {
			const others = this.releases.get(release.name);
			if (others) others.push(release);
			else this.releases.set(release.name, [release]);
		}
		for (const versions of this.releases.values())
			versions.sort((a, b) => compareVersions(b.version, a.version));
	}

	static async download(): Promise<LibraryIndex> {
		const response = await fetch(INDEX);
		if (!response.ok) throw new Error(`Library index: ${response.status}`);
		const { libraries } = (await response.json()) as {
			libraries: LibraryRelease[];
		};
		return new LibraryIndex(libraries);
	}

	/** The newest version that is allowed */
	find(name: string, constraint?: string): LibraryRelease | undefined {
		return this.releases
			.get(name)
			?.find(({ version }) => satisfies(version, constraint));
	}
}

/** Whether a library says that it works on an architecture, like avr */
export const supports = (
	{ architectures }: Pick<LibraryRelease, "architectures">,
	architecture: string,
) =>
	!architectures?.length ||
	architectures.includes("*") ||
	architectures.includes(architecture);
