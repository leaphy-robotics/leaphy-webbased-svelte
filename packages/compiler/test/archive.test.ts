import { expect, test } from "vitest";
import { readArchive, writeArchive } from "../src/archive";

/** An ELF file without any symbols */
function emptyObject(size: number) {
	const data = new Uint8Array(size);
	const view = new DataView(data.buffer);
	view.setUint32(32, 52, true);
	view.setUint16(46, 40, true);
	view.setUint16(48, 1, true);
	return data;
}

test("reads what it wrote, also long names and odd sizes", () => {
	const members = [
		{ name: "short.o", data: emptyObject(93) },
		{ name: "a-name-that-is-too-long.cpp.o", data: emptyObject(100) },
		{ name: "another-name-that-is-long.o", data: emptyObject(101) },
	];
	expect(readArchive(writeArchive(members))).toEqual(members);
});
