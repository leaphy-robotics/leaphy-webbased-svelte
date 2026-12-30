// The same conversion as PlatformIO does for .ino files (platformio/builder/tools/pioino.py),
// so a sketch compiles in the browser if it does on the server.

const PROTOTYPE =
	/^((?:template<.*>\s*)?(?:[a-z_\d&]+\*?\s+){1,2}([a-z_\d]+\s*)\([a-z_,.*&[\]\s\d]*\))\s*(\{|;)/gim;
const NOT_A_FUNCTION = /^\s*(if|else|while)\b|\b(if|else|while)\s*\(/;

/** Blanks out comments, but keeps every character that follows in its place */
function withoutComments(code: string): string {
	return code.replace(
		/"(?:\\[\s\S]|[^"\\\n])*"|'(?:\\[\s\S]|[^'\\\n])*'|\/\/.*|\/\*[\s\S]*?\*\//g,
		(match) => (match.startsWith("/") ? match.replace(/[^\n]/g, " ") : match),
	);
}

/** Turns a sketch into C++: includes Arduino.h and declares functions before they are used */
export function sketchToCpp(sketch: string, name = "sketch.ino"): string {
	const start = `#include <Arduino.h>\n#line 1 "${name}"\n`;
	const code = withoutComments(sketch);

	const matches = [...code.matchAll(PROTOTYPE)].filter(
		([, prototype]) => !NOT_A_FUNCTION.test(prototype),
	);
	const declared = new Set(
		matches.filter((m) => m[3] === ";").map((m) => m[1].trim()),
	);
	const functions = matches.filter((m) => !declared.has(m[1].trim()));
	if (!functions.length) return start + sketch;

	// Declare them before the first function, or before the first use as a pointer
	let position = functions[0].index;
	const names = functions.map((m) => m[2].trim()).join("|");
	const pointer = code
		.slice(0, position)
		.match(new RegExp(`\\([^&(]*&(${names})[^)]*\\)`));
	if (pointer?.index !== undefined) {
		position = code.lastIndexOf("\n", pointer.index) + 1;
	}

	const line = sketch.slice(0, position).split("\n").length;
	return [
		start + sketch.slice(0, position),
		...functions.map((m) => `${m[1].trim()};`),
		`#line ${line} "${name}"`,
		sketch.slice(position),
	].join("\n");
}
