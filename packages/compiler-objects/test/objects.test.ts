import { expect, test } from "vitest";
import { Dependencies } from "../../blocks/src/generators/arduino/dependencies";
import manifest from "../assets/manifest.json";
import lock from "../libraries.lock.json";

/** Doesn't compile with the current ESP32 core, only projects with an old model use it */
const NOT_INCLUDED = [Dependencies.TENSORFLOW_ESP32];

test.each(
	Object.values(Dependencies).filter((d) => !NOT_INCLUDED.includes(d)),
)("the assets have %s, otherwise run pnpm build:objects", (specification) => {
	const [name, version] = specification.split("/").at(-1)?.split(/[@#]/) ?? [];
	const libraries: Record<string, { version: string }> = manifest.libraries;
	expect(`${libraries[name]?.version}.`).toContain(`${version}.`);
});

test("the assets are built from the lock file", () => {
	const built = Object.entries(manifest.libraries);
	expect(built.map(([name, { version }]) => `${name}@${version}`)).toEqual(
		lock.map(({ name, version }) => `${name}@${version}`),
	);
});
