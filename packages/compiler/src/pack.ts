/** Files by their path */
export type Files = Map<string, Uint8Array>;

/**
 * Puts files in a single one, to load them with one request:
 * the size of the index (4 bytes), the index as JSON, and the contents.
 */
export function pack(files: Files): Uint8Array {
	const index = new TextEncoder().encode(
		JSON.stringify([...files].map(([path, data]) => [path, data.length])),
	);
	const size = [...files.values()].reduce((sum, data) => sum + data.length, 0);

	const packed = new Uint8Array(4 + index.length + size);
	new DataView(packed.buffer).setUint32(0, index.length);
	packed.set(index, 4);
	let offset = 4 + index.length;
	for (const data of files.values()) {
		packed.set(data, offset);
		offset += data.length;
	}
	return packed;
}

export function unpack(packed: Uint8Array): Files {
	const view = new DataView(packed.buffer, packed.byteOffset);
	let offset = 4 + view.getUint32(0);
	const index: [string, number][] = JSON.parse(
		new TextDecoder().decode(packed.subarray(4, offset)),
	);

	const files: Files = new Map();
	for (const [path, size] of index) {
		files.set(path, packed.subarray(offset, offset + size));
		offset += size;
	}
	return files;
}
