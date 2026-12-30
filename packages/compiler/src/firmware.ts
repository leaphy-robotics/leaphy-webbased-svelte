import { readLoadedSections } from "./objects.ts";

// Turns a linked program into a firmware image for the ESP32-S3, the same way as
// "esptool elf2image" (ESP32FirmwareImage in esptool/bin_image.py)

/** The ESP32-S3 maps flash into memory in pages of this size */
const PAGE = 0x10000;
const HEADER_SIZE = 24;
const SEGMENT_HEADER_SIZE = 8;
/** Where the hash of the ELF file goes: in the app description, at the start of the image */
const ELF_HASH_OFFSET = 0xb0;
const CHECKSUM_SEED = 0xef;

interface Segment {
	address: number;
	data: Uint8Array;
}

const isInFlash = ({ address }: Segment) =>
	(address >= 0x42000000 && address < 0x44000000) ||
	(address >= 0x3c000000 && address < 0x3e000000);

function header(segments: number, entry: number): Uint8Array {
	const data = new Uint8Array(HEADER_SIZE);
	const view = new DataView(data.buffer);
	data.set([
		0xe9, // magic number
		segments,
		2, // flash mode: DIO, the bootloader switches to QIO
		0x4f, // flash size and frequency: 16 MB, 80 MHz
	]);
	view.setUint32(4, entry, true);
	data[8] = 0xee; // no write protect pin
	view.setUint16(12, 9, true); // chip: ESP32-S3
	view.setUint16(17, 0xffff, true); // works on all revisions of the chip
	data[23] = 1; // there is a hash at the end
	return data;
}

/** Combines sections that directly follow each other, and makes them a multiple of 4 bytes */
function mergeAdjacent(sections: Segment[]): Segment[] {
	const merged: Segment[] = [];
	for (const { address, data } of sections) {
		const padded = new Uint8Array(Math.ceil(data.length / 4) * 4);
		padded.set(data);
		const last = merged.at(-1);
		if (
			last &&
			isInFlash(last) === isInFlash({ address, data }) &&
			last.address + last.data.length === address
		) {
			const both = new Uint8Array(last.data.length + padded.length);
			both.set(last.data);
			both.set(padded, last.data.length);
			last.data = both;
		} else {
			merged.push({ address, data: padded });
		}
	}
	return merged;
}

async function sha256(data: Uint8Array): Promise<Uint8Array> {
	return new Uint8Array(
		await crypto.subtle.digest("SHA-256", data as Uint8Array<ArrayBuffer>),
	);
}

export async function firmwareImage(elf: Uint8Array): Promise<Uint8Array> {
	const { entry, sections } = readLoadedSections(elf);
	const segments = mergeAdjacent(sections);
	const inFlash = segments.filter(isInFlash);
	const inRam = segments.filter((segment) => !isInFlash(segment));

	const ordered: Segment[] = [];
	let offset = HEADER_SIZE;
	const add = (segment: Segment) => {
		ordered.push(segment);
		offset += SEGMENT_HEADER_SIZE + segment.data.length;
	};
	for (const segment of inFlash) {
		// It has to be at the same place in a page of flash as in memory. Fill the
		// space before it with segments for the RAM, those can be anywhere.
		const target = segment.address % PAGE;
		while ((offset + SEGMENT_HEADER_SIZE) % PAGE !== target) {
			const end = offset + 2 * SEGMENT_HEADER_SIZE;
			const size = (target - (end % PAGE) + PAGE) % PAGE;
			const [next] = inRam;
			if (next && size > SEGMENT_HEADER_SIZE) {
				const data = next.data.subarray(0, size);
				add({ address: next.address, data });
				next.address += data.length;
				next.data = next.data.subarray(data.length);
				if (!next.data.length) inRam.shift();
			} else {
				add({ address: 0, data: new Uint8Array(size) });
			}
		}
		add(segment);
	}
	inRam.forEach(add);

	// The checksum is the last byte of a block of 16, after that comes the hash
	const end = Math.floor(offset / 16) * 16 + 16;
	const image = new Uint8Array(end + 32);
	const view = new DataView(image.buffer);
	image.set(header(ordered.length, entry));
	offset = HEADER_SIZE;
	for (const { address, data } of ordered) {
		view.setUint32(offset, address, true);
		view.setUint32(offset + 4, data.length, true);
		image.set(data, offset + SEGMENT_HEADER_SIZE);
		offset += SEGMENT_HEADER_SIZE + data.length;
	}
	image.set(await sha256(elf), ELF_HASH_OFFSET);

	let checksum = CHECKSUM_SEED;
	offset = HEADER_SIZE;
	for (const { data } of ordered) {
		offset += SEGMENT_HEADER_SIZE;
		for (const byte of image.subarray(offset, offset + data.length))
			checksum ^= byte;
		offset += data.length;
	}
	image[end - 1] = checksum;
	image.set(await sha256(image.subarray(0, end)), end);
	return image;
}
