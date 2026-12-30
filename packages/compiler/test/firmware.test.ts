import { createHash } from "node:crypto";
import { expect, test } from "vitest";
import { firmwareImage } from "../src/firmware";

const FLASH_DATA = 0x3c040020;
const RAM = 0x3fc93a00;
const FLASH_CODE = 0x42000020;

/** A minimal ELF file with these sections */
function createElf(entry: number, sections: [number, Uint8Array][]) {
	const HEADER = 52;
	const SECTION_HEADER = 40;
	const contents = sections.reduce((sum, [, data]) => sum + data.length, 0);
	const table = HEADER + contents;
	const elf = new Uint8Array(table + (sections.length + 1) * SECTION_HEADER);
	const view = new DataView(elf.buffer);
	view.setUint32(24, entry, true);
	view.setUint32(32, table, true);
	view.setUint16(46, SECTION_HEADER, true);
	view.setUint16(48, sections.length + 1, true);

	let offset = HEADER;
	sections.forEach(([address, data], i) => {
		elf.set(data, offset);
		const header = table + (i + 1) * SECTION_HEADER;
		[0, 1, 2, address, offset, data.length].forEach((value, field) => {
			view.setUint32(header + field * 4, value, true);
		});
		offset += data.length;
	});
	return elf;
}

function readSegments(image: Uint8Array) {
	const view = new DataView(image.buffer);
	let offset = 24;
	return Array.from({ length: image[1] }, () => {
		const address = view.getUint32(offset, true);
		const size = view.getUint32(offset + 4, true);
		const segment = { address, size, offset: offset + 8 };
		offset += 8 + size;
		return segment;
	});
}

test("puts flash at the same place in a page as in memory", async () => {
	const elf = createElf(0x40375bb4, [
		// More than a page
		[FLASH_DATA, new Uint8Array(200_000)],
		[RAM, new Uint8Array(101).fill(1)],
		[FLASH_CODE, new Uint8Array(40).fill(2)],
	]);
	const image = await firmwareImage(elf);
	const segments = readSegments(image);

	const inFlash = segments.filter(({ address }) =>
		[FLASH_DATA, FLASH_CODE].includes(address),
	);
	expect(inFlash).toHaveLength(2);
	for (const { address, offset } of inFlash)
		expect(offset % 0x10000).toBe(address % 0x10000);

	// Sizes are a multiple of 4
	const ram = segments.filter(
		({ address }) => address >= RAM && address < RAM + 104,
	);
	expect(ram.reduce((sum, { size }) => sum + size, 0)).toBe(104);
});

test("ends with a checksum and a hash", async () => {
	const elf = createElf(0x40375bb4, [[FLASH_DATA, new Uint8Array(300)]]);
	const image = await firmwareImage(elf);

	const [{ offset, size }] = readSegments(image);
	const checksum = image
		.subarray(offset, offset + size)
		.reduce((sum, byte) => sum ^ byte, 0xef);
	expect(image.at(-33)).toBe(checksum);
	expect((image.length - 32) % 16).toBe(0);

	const hash = createHash("sha256").update(image.subarray(0, -32)).digest();
	expect(Buffer.from(image.subarray(-32))).toEqual(hash);
});
