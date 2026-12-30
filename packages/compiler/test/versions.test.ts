import { expect, test } from "vitest";
import { LibraryIndex, type LibraryRelease } from "../src/library-index";
import { satisfies } from "../src/versions";

test.each([
	["2.5.18", undefined, true],
	["2.5.18", "2.5", true],
	["2.50.0", "2.5", false],
	["1.10.0", ">=1.9.0", true],
	["1.10.0", ">=1.2.0 && <1.9.0", false],
	["1.5.0", "(>=1.2.0 && <2.0.0)", true],
	["1.5.0", "=1.5.0", true],
	["2.0.0", "^1.2.0", false],
])("%s with %s: %s", (version, constraint, expected) => {
	expect(satisfies(version, constraint)).toBe(expected);
});

test("finds the newest version that is allowed", () => {
	const index = new LibraryIndex(
		["1.9.0", "2.0.0", "1.10.0"].map(
			(version) => ({ name: "Servo", version }) as LibraryRelease,
		),
	);
	expect(index.find("Servo")?.version).toBe("2.0.0");
	expect(index.find("Servo", "<2.0.0")?.version).toBe("1.10.0");
	expect(index.find("Other")).toBeUndefined();
});
