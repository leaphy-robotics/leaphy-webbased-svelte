/** Reads the parts of compiled (ELF) objects that are needed to link them */
import type { Board } from "./boards.ts";
import { CompileError } from "./tools.ts";

interface Section {
	name: string;
	type: number;
	flags: number;
	address: number;
	data: Uint8Array;
	size: number;
	link: number;
}

const SHT_PROGBITS = 1;
const SHT_SYMTAB = 2;
const SHT_NOBITS = 8;
const SHT_INIT_ARRAY = 14;
const SHT_FINI_ARRAY = 15;
const SHF_ALLOC = 2;
const SHF_WRITE = 1;

function readString(data: Uint8Array, start: number): string {
	return new TextDecoder().decode(data.subarray(start, data.indexOf(0, start)));
}

function readSections(elf: Uint8Array): Section[] {
	const view = new DataView(elf.buffer, elf.byteOffset, elf.length);
	const table = view.getUint32(32, true);
	const entrySize = view.getUint16(46, true);
	const count = view.getUint16(48, true);
	const namesIndex = view.getUint16(50, true);

	const headers = Array.from({ length: count }, (_, index) => {
		const field = (n: number) =>
			view.getUint32(table + index * entrySize + n * 4, true);
		const type = field(1);
		const size = field(5);
		return {
			nameOffset: field(0),
			type,
			flags: field(2),
			address: field(3),
			data: elf.subarray(
				field(4),
				type === SHT_NOBITS ? field(4) : field(4) + size,
			),
			size,
			link: field(6),
		};
	});
	const names = headers[namesIndex].data;
	return headers.map(({ nameOffset, ...section }) => ({
		...section,
		name: readString(names, nameOffset),
	}));
}

export interface Symbols {
	defined: string[];
	/** What has to come from another object. Weak references don't have to exist. */
	missing: string[];
}

/** The symbols of an object that was compiled with -flto, these are not in the normal table */
function readLtoSymbols(data: Uint8Array): Symbols {
	const symbols: Symbols = { defined: [], missing: [] };
	const UNDEFINED = 2;
	const WEAK_UNDEFINED = 3;

	let offset = 0;
	while (offset < data.length) {
		const name = readString(data, offset);
		offset = data.indexOf(0, offset) + 1; // name
		offset = data.indexOf(0, offset) + 1; // comdat group
		const kind = data[offset];
		offset += 1 + 1 + 8 + 4; // kind, visibility, size, slot

		if (kind === UNDEFINED) symbols.missing.push(name);
		else if (kind !== WEAK_UNDEFINED) symbols.defined.push(name);
	}
	return symbols;
}

function readElfSymbols(sections: Section[], table: Section): Symbols {
	const symbols: Symbols = { defined: [], missing: [] };
	const names = sections[table.link].data;
	const { data } = table;
	const view = new DataView(data.buffer, data.byteOffset, data.length);
	const LOCAL = 0;
	const GLOBAL = 1;

	for (let offset = 0; offset < data.length; offset += 16) {
		const binding = data[offset + 12] >> 4;
		if (binding === LOCAL) continue;

		const name = readString(names, view.getUint32(offset, true));
		if (view.getUint16(offset + 14, true) !== 0) symbols.defined.push(name);
		else if (binding === GLOBAL) symbols.missing.push(name);
	}
	return symbols;
}

export function isLto(object: Uint8Array): boolean {
	return readSections(object).some((s) => s.name.startsWith(".gnu.lto_"));
}

export function readSymbols(object: Uint8Array): Symbols {
	const sections = readSections(object);
	const lto = sections.find((s) => s.name.startsWith(".gnu.lto_.symtab"));
	if (lto) return readLtoSymbols(lto.data);

	const table = sections.find((s) => s.type === SHT_SYMTAB);
	return table ? readElfSymbols(sections, table) : { defined: [], missing: [] };
}

/**
 * Picks the objects a program needs, like a linker does with archives: only
 * those that define something that is still missing. Unused ones can't be left
 * to the optimizer, because it always keeps their interrupt handlers.
 */
export function selectObjects<T extends { symbols: Symbols }>(
	program: Symbols[],
	available: T[],
): T[] {
	const providers = new Map<string, T>();
	for (const object of available) {
		for (const name of object.symbols.defined) {
			if (!providers.has(name)) providers.set(name, object);
		}
	}

	const defined = new Set(program.flatMap((symbols) => symbols.defined));
	const queue = ["main", ...program.flatMap((s) => s.missing)];
	const selected = new Set<T>();
	for (let name = queue.pop(); name !== undefined; name = queue.pop()) {
		if (defined.has(name)) continue;
		defined.add(name);

		const object = providers.get(name);
		if (!object || selected.has(object)) continue;
		selected.add(object);
		for (const other of object.symbols.defined) defined.add(other);
		queue.push(...object.symbols.missing);
	}
	return available.filter((object) => selected.has(object));
}

/** How much memory a linked program takes on the board */
export function programSize(elf: Uint8Array): { flash: number; ram: number } {
	let flash = 0;
	let ram = 0;
	for (const section of readSections(elf)) {
		if (!(section.flags & SHF_ALLOC) || section.name === ".eeprom") continue;
		if (section.type !== SHT_NOBITS) flash += section.size;
		if (section.flags & SHF_WRITE && section.name !== ".text")
			ram += section.size;
	}
	return { flash, ram };
}

/** Throws when a program doesn't fit on the board */
export function checkSize(size: { flash: number; ram: number }, board: Board) {
	if (size.flash > board.flash) {
		throw new CompileError(
			`The program is too big: it takes ${size.flash} bytes, the board has room for ${board.flash}`,
		);
	}
	if (size.ram > board.ram) {
		throw new CompileError(
			`The program needs too much memory: it takes ${size.ram} bytes, the board has ${board.ram}`,
		);
	}
}

/** The sections of a program that have contents, ordered by address */
export function readLoadedSections(elf: Uint8Array) {
	const types = [SHT_PROGBITS, SHT_INIT_ARRAY, SHT_FINI_ARRAY];
	const view = new DataView(elf.buffer, elf.byteOffset, elf.length);
	return {
		entry: view.getUint32(24, true),
		sections: readSections(elf)
			.filter(
				({ type, address, size }) => types.includes(type) && address && size,
			)
			.map(({ address, data }) => ({ address, data }))
			.sort((a, b) => a.address - b.address),
	};
}
