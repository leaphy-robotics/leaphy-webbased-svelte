import { expect, test } from "vitest";
import { pack, unpack } from "../src/pack";

test("unpacks what was packed", () => {
	const files = new Map([
		["/a.h", new Uint8Array([1, 2, 3])],
		["/empty", new Uint8Array()],
		["/ü.o", new Uint8Array([4])],
	]);
	const unpacked = unpack(pack(files));
	expect([...unpacked.keys()]).toEqual([...files.keys()]);
	expect([...unpacked.values()].map((data) => [...data])).toEqual([
		[1, 2, 3],
		[],
		[4],
	]);
});
