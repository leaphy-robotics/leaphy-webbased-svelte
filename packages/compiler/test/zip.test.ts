import { expect, test } from "vitest";
import { unzip } from "../src/zip";
import { makeZip } from "./make-zip";

test.each([0, 8])("unpacks what was asked for (method %d)", async (method) => {
	const packed = makeZip(
		{ "Lib-1.0/": "", "Lib-1.0/src/a.h": "one", "Lib-1.0/README.md": "two" },
		method,
	);
	const files = await unzip(packed, (paths) => {
		expect(paths).toEqual(["src/a.h", "README.md"]);
		return ["src/a.h"];
	});
	expect([...files.keys()]).toEqual(["src/a.h"]);
	expect(new TextDecoder().decode(files.get("src/a.h"))).toBe("one");
});

test("rejects something else", async () => {
	await expect(unzip(new Uint8Array(100), (p) => p)).rejects.toThrow("zip");
});
