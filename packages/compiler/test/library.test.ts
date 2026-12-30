import { expect, test } from "vitest";
import { isCompiled, selectCode } from "../src/library";

test("only uses src when there is one", () => {
	const paths = ["src/b/c.cpp", "src/a.h", "old.cpp", "examples/x.cpp"];
	const code = selectCode(paths);
	expect(code).toEqual(["src/a.h", "src/b/c.cpp"]);
	expect(code.filter(isCompiled)).toEqual(["src/b/c.cpp"]);
});

test("older libraries can include files of any directory", () => {
	const paths = [
		"a.cpp",
		"a.h",
		"README.md",
		"utility/b.c",
		"util/regtype.h",
		"util/included.cpp",
		"examples/Blink/x.cpp",
		"library.properties",
	];
	const code = selectCode(paths);
	expect(code).toEqual([
		"a.cpp",
		"a.h",
		"util/included.cpp",
		"util/regtype.h",
		"utility/b.c",
	]);
	expect(code.filter(isCompiled)).toEqual(["a.cpp", "utility/b.c"]);
});
