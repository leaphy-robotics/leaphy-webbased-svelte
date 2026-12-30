import { expect, test } from "vitest";
import { sketchToCpp } from "../src/sketch";

test("includes Arduino.h and keeps the line numbers", () => {
	expect(sketchToCpp("int x;\n", "a.ino")).toBe(
		'#include <Arduino.h>\n#line 1 "a.ino"\nint x;\n',
	);
});

test("declares functions before the first one, after the types they use", () => {
	const cpp = sketchToCpp(
		"#include <Servo.h>\nstruct P { int x; };\nvoid setup() {\n  go(1);\n}\nvoid go(int speed) {\n}\n",
	);
	expect(cpp).toContain(
		'struct P { int x; };\n\nvoid setup();\nvoid go(int speed);\n#line 3 "sketch.ino"\nvoid setup() {',
	);
});

test("skips statements, comments and functions that are declared already", () => {
	const cpp = sketchToCpp(
		"int f(int a);\n// void nothing() {\nint f(int a) {\n  if (a) {\n  } else if (a) {\n  }\n}\n",
	);
	expect(cpp).toBe(
		`#include <Arduino.h>\n#line 1 "sketch.ino"\nint f(int a);\n// void nothing() {\nint f(int a) {\n  if (a) {\n  } else if (a) {\n  }\n}\n`,
	);
});
