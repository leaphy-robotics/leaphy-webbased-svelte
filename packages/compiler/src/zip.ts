import type { Files } from "./pack.ts";

const END = 0x06054b50;
const END_SIZE = 22;
const STORED = 0;
const DEFLATED = 8;

async function inflate(data: Uint8Array): Promise<Uint8Array> {
	const stream = new Blob([data as Uint8Array<ArrayBuffer>])
		.stream()
		.pipeThrough(new DecompressionStream("deflate-raw"));
	return new Uint8Array(await new Response(stream).arrayBuffer());
}

/**
 * Unpacks a zip file that has everything in one directory, without that directory.
 * Gives all paths first, to only unpack the files that are needed.
 */
export async function unzip(
	zip: Uint8Array,
	select: (paths: string[]) => string[],
): Promise<Files> {
	const view = new DataView(zip.buffer, zip.byteOffset, zip.length);
	let end = zip.length - END_SIZE;
	while (end >= 0 && view.getUint32(end, true) !== END) end--;
	if (end < 0) throw new Error("This is not a zip file");

	const entries = new Map<string, () => Uint8Array | Promise<Uint8Array>>();
	const count = view.getUint16(end + 10, true);
	let offset = view.getUint32(end + 16, true);
	for (let i = 0; i < count; i++) {
		const method = view.getUint16(offset + 10, true);
		const size = view.getUint32(offset + 20, true);
		const nameLength = view.getUint16(offset + 28, true);
		const extraLength = view.getUint16(offset + 30, true);
		const commentLength = view.getUint16(offset + 32, true);
		const header = view.getUint32(offset + 42, true);
		const path = new TextDecoder().decode(
			zip.subarray(offset + 46, offset + 46 + nameLength),
		);
		offset += 46 + nameLength + extraLength + commentLength;
		if (path.endsWith("/")) continue;

		entries.set(path.slice(path.indexOf("/") + 1), () => {
			// The sizes in this header can be different from those in the index
			const start =
				header +
				30 +
				view.getUint16(header + 26, true) +
				view.getUint16(header + 28, true);
			const data = zip.subarray(start, start + size);
			if (method === STORED) return data;
			if (method === DEFLATED) return inflate(data);
			throw new Error(`${path} is compressed in an unknown way: ${method}`);
		});
	}

	return new Map(
		await Promise.all(
			select([...entries.keys()]).map(
				async (path): Promise<[string, Uint8Array]> => [
					path,
					(await entries.get(path)?.()) as Uint8Array,
				],
			),
		),
	);
}
