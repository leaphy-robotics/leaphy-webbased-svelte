import { crc32, deflateRawSync } from "node:zlib";

/** A zip file, compressed or not */
export function makeZip(files: Record<string, string>, method = 8): Uint8Array {
	const parts: Buffer[] = [];
	const index: Buffer[] = [];
	let offset = 0;
	for (const [path, text] of Object.entries(files)) {
		const content = Buffer.from(text);
		const data = method === 8 ? deflateRawSync(content) : content;
		const name = Buffer.from(path);
		const header = Buffer.alloc(30);
		header.writeUInt32LE(0x04034b50, 0);
		header.writeUInt16LE(method, 8);
		header.writeUInt32LE(crc32(content), 14);
		header.writeUInt32LE(data.length, 18);
		header.writeUInt32LE(content.length, 22);
		header.writeUInt16LE(name.length, 26);
		const entry = Buffer.alloc(46);
		entry.writeUInt32LE(0x02014b50, 0);
		header.copy(entry, 6, 4, 30);
		entry.writeUInt32LE(offset, 42);
		parts.push(header, name, data);
		index.push(entry, name);
		offset += header.length + name.length + data.length;
	}
	const end = Buffer.alloc(22);
	end.writeUInt32LE(0x06054b50, 0);
	end.writeUInt16LE(Object.keys(files).length, 10);
	end.writeUInt32LE(offset, 16);
	return new Uint8Array(Buffer.concat([...parts, ...index, end]));
}
