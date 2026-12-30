import { readSymbols } from "./objects.ts";

// Reads and writes archives (.a files) in the format of GNU ar

const MAGIC = "!<arch>\n";
const HEADER_SIZE = 60;

export interface Member {
	name: string;
	data: Uint8Array;
}

const decode = (data: Uint8Array) => new TextDecoder("latin1").decode(data);

export function readArchive(archive: Uint8Array): Member[] {
	const members: Member[] = [];
	let longNames = "";
	let offset = MAGIC.length;
	while (offset + HEADER_SIZE <= archive.length) {
		const header = decode(archive.subarray(offset, offset + HEADER_SIZE));
		const name = header.slice(0, 16).trimEnd();
		const size = Number(header.slice(48, 58));
		const start = offset + HEADER_SIZE;
		const data = archive.subarray(start, start + size);
		offset = start + size + (size % 2);

		if (name === "//") {
			longNames = decode(data);
		} else if (/^\/\d+$/.test(name)) {
			const from = Number(name.slice(1));
			members.push({
				name: longNames.slice(from, longNames.indexOf("/\n", from)),
				data,
			});
		} else if (name !== "/" && name !== "/SYM64/") {
			members.push({ name: name.replace(/\/$/, ""), data });
		}
	}
	return members;
}

export function writeArchive(members: Member[]): Uint8Array {
	const encoder = new TextEncoder();
	let longNames = "";
	const headerNames = members.map(({ name }) => {
		if (name.length < 16) return `${name}/`;
		const reference = `/${longNames.length}`;
		longNames += `${name}/\n`;
		return reference;
	});

	const names = encoder.encode(longNames);
	const symbols = members.map(({ data }) => readSymbols(data).defined);
	const symbolNames = encoder.encode(
		symbols
			.flat()
			.map((symbol) => `${symbol}\0`)
			.join(""),
	);
	const padded = (size: number) => size + (size % 2);
	const index = new Uint8Array(
		4 + symbols.flat().length * 4 + symbolNames.length,
	);
	let offset =
		MAGIC.length +
		HEADER_SIZE +
		padded(index.length) +
		(names.length ? HEADER_SIZE + padded(names.length) : 0);

	const view = new DataView(index.buffer);
	view.setUint32(0, symbols.flat().length);
	let entry = 4;
	members.forEach(({ data }, i) => {
		for (const _ of symbols[i]) {
			view.setUint32(entry, offset);
			entry += 4;
		}
		offset += HEADER_SIZE + padded(data.length);
	});
	index.set(symbolNames, entry);

	const archive = new Uint8Array(offset).fill(10);
	archive.set(encoder.encode(MAGIC));
	let position = MAGIC.length;
	const write = (name: string, data: Uint8Array) => {
		const fields = [
			name.padEnd(16),
			"0".padEnd(12), // date
			"0".padEnd(6), // user
			"0".padEnd(6), // group
			"644".padEnd(8),
			String(data.length).padEnd(10),
			"`\n",
		];
		archive.set(encoder.encode(fields.join("")), position);
		archive.set(data, position + HEADER_SIZE);
		position += HEADER_SIZE + padded(data.length);
	};
	write("/", index);
	if (names.length) write("//", names);
	members.forEach(({ data }, i) => {
		write(headerNames[i], data);
	});
	return archive;
}
