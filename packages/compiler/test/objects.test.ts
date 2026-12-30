import { expect, test } from "vitest";
import { selectObjects } from "../src/objects";

const object = (name: string, defined: string[], missing: string[] = []) => ({
	name,
	symbols: { defined, missing },
});

test("selects only what is used, also indirectly", () => {
	const objects = [
		object("Servo", ["attach", "__vector_11"], ["pinMode"]),
		object("Tone", ["tone", "__vector_7"]),
		object("main", ["main"], ["setup", "loop", "init"]),
		object("wiring", ["init", "delay"]),
		object("digital", ["pinMode"]),
	];
	const sketch = { defined: ["setup", "loop"], missing: ["attach"] };
	expect(selectObjects([sketch], objects).map(({ name }) => name)).toEqual([
		"Servo",
		"main",
		"wiring",
		"digital",
	]);
});

test("takes the first of two objects with the same symbol", () => {
	const objects = [object("library", ["main"]), object("core", ["main"])];
	expect(selectObjects([], objects).map(({ name }) => name)).toEqual([
		"library",
	]);
});
