/**
 * The text form of blocks that the help robot reads and writes. It is the same
 * format in both directions: the student's workspace is written out in it, and
 * the snippets the help robot wants to show are parsed from it.
 *
 * A block is its type with its fields and plugged-in blocks as named arguments.
 * Blocks that hold other blocks list them in named braces, and blocks under each
 * other are just written on following lines:
 *
 *   leaphy_start() STACK {
 *     controls_repeat_forever() DO {
 *       controls_if(IF0=logic_compare(OP=LT, A=leaphy_sonar_read(TRIG_PIN=7, ECHO_PIN=8), B=10)) DO0 {
 *         ___
 *       }
 *     }
 *   }
 *
 * - `NAME=value` is a field when the block has a field with that name, otherwise
 *   the block plugged into that input.
 * - Plugged-in values have short forms: `10` is a number block, `"hi"` a text
 *   block, `true`/`false` a yes/no block and `$speed` reads the variable speed.
 * - `___` is a gap: an empty spot in the student's program, or a spot the student
 *   has to fill in themselves in a snippet.
 * - A blank line starts a new, separate stack of blocks. `#` starts a comment.
 * - `state=...` carries a block's extra state (its mutation) when it has one that
 *   can't be read from its arguments.
 *
 * This file only knows the syntax: it turns text into a tree and back, without
 * knowing which blocks exist. See parse.ts and serialize.ts for that.
 */

export const GAP = "___";

export type ValueNode =
	| { kind: "block"; block: BlockNode }
	| { kind: "number"; value: number }
	| { kind: "string"; value: string }
	| { kind: "boolean"; value: boolean }
	| { kind: "variable"; name: string }
	/** A bare word such as LT, A0 or HIGH. Only fields take these. */
	| { kind: "word"; value: string }
	/** A list or object, for fields whose value is not a single word */
	| { kind: "json"; value: unknown }
	| { kind: "gap" };

export interface BlockNode {
	type: string;
	args: { name: string; value: ValueNode; line: number }[];
	statements: { name: string; stack: StackNode }[];
	line: number;
}

/** Blocks under each other. A gap stands for blocks the student still has to add. */
export type StackNode = (BlockNode | { gap: true; line: number })[];

export class PseudocodeError extends Error {
	constructor(
		message: string,
		public line: number,
	) {
		super(`Line ${line}: ${message}`);
	}
}

interface Token {
	kind: "word" | "number" | "string" | "variable" | "json" | "symbol" | "end";
	text: string;
	value?: unknown;
	line: number;
	/** Whether an empty line comes before this token */
	blankBefore: boolean;
}

const WORD = /[A-Za-z0-9_.+-]/;

function tokenize(source: string): Token[] {
	const tokens: Token[] = [];
	let i = 0;
	let line = 1;
	let newlines = 0;

	const push = (kind: Token["kind"], text: string, value?: unknown) => {
		tokens.push({ kind, text, value, line, blankBefore: newlines > 1 });
		newlines = 0;
	};

	/** Reads a quoted string starting at i, returns its value */
	const readString = () => {
		let end = i + 1;
		while (end < source.length && source[end] !== '"') {
			if (source[end] === "\\") end++;
			if (source[end] === "\n") break;
			end++;
		}
		if (source[end] !== '"')
			throw new PseudocodeError('This text has no closing "', line);
		const raw = source.slice(i, end + 1);
		i = end + 1;
		try {
			return JSON.parse(raw) as string;
		} catch {
			throw new PseudocodeError(`Can't read the text ${raw}`, line);
		}
	};

	/** Reads a [list] or {object} that is a field value, starting at i */
	const readJson = () => {
		const open = source[i];
		const close = open === "[" ? "]" : "}";
		let depth = 0;
		let end = i;
		for (; end < source.length; end++) {
			const char = source[end];
			if (char === '"') {
				end++;
				while (end < source.length && source[end] !== '"') {
					if (source[end] === "\\") end++;
					end++;
				}
			} else if (char === open) depth++;
			else if (char === close && --depth === 0) break;
		}
		const raw = source.slice(i, end + 1);
		try {
			const value = JSON.parse(raw);
			line += raw.split("\n").length - 1;
			i = end + 1;
			return { raw, value };
		} catch {
			throw new PseudocodeError(
				`Can't read the value ${raw.slice(0, 40)}`,
				line,
			);
		}
	};

	while (i < source.length) {
		const char = source[i];
		if (char === "\n") {
			line++;
			newlines++;
			i++;
		} else if (char === " " || char === "\t" || char === "\r") {
			i++;
		} else if (char === "#") {
			while (i < source.length && source[i] !== "\n") i++;
		} else if (char === '"') {
			const at = line;
			const value = readString();
			tokens.push({
				kind: "string",
				text: JSON.stringify(value),
				value,
				line: at,
				blankBefore: newlines > 1,
			});
			newlines = 0;
		} else if (char === "$") {
			i++;
			if (source[i] === '"') {
				push("variable", "$", readString());
			} else {
				let end = i;
				while (end < source.length && WORD.test(source[end])) end++;
				if (end === i)
					throw new PseudocodeError("A variable name is missing after $", line);
				push("variable", "$", source.slice(i, end));
				i = end;
			}
		} else if (
			(char === "[" || char === "{") &&
			tokens.at(-1)?.text === "=" &&
			tokens.at(-1)?.kind === "symbol"
		) {
			const { raw, value } = readJson();
			push("json", raw, value);
		} else if ("(){},=".includes(char)) {
			push("symbol", char);
			i++;
		} else if (WORD.test(char)) {
			let end = i;
			while (end < source.length && WORD.test(source[end])) end++;
			const text = source.slice(i, end);
			i = end;
			if (/^[+-]?(\d+\.?\d*|\.\d+)$/.test(text))
				push("number", text, Number(text));
			else push("word", text);
		} else {
			throw new PseudocodeError(`Unexpected character ${char}`, line);
		}
	}

	tokens.push({ kind: "end", text: "", line, blankBefore: newlines > 1 });
	return tokens;
}

/** Turns pseudocode into the separate stacks of blocks it describes. */
export function parseSyntax(source: string): StackNode[] {
	const tokens = tokenize(source);
	let position = 0;

	const peek = (offset = 0) =>
		tokens[Math.min(position + offset, tokens.length - 1)];
	const next = () => tokens[position++];
	const isSymbol = (token: Token, text: string) =>
		token.kind === "symbol" && token.text === text;
	const expect = (text: string, where: string) => {
		const token = next();
		if (!isSymbol(token, text))
			throw new PseudocodeError(
				`Expected ${text} ${where}, found ${token.text || "the end"}`,
				token.line,
			);
	};

	function parseValue(): ValueNode {
		const token = peek();
		if (token.kind === "word" && isSymbol(peek(1), "("))
			return { kind: "block", block: parseBlock() };

		next();
		switch (token.kind) {
			case "number":
				return { kind: "number", value: token.value as number };
			case "string":
				return { kind: "string", value: token.value as string };
			case "variable":
				return { kind: "variable", name: token.value as string };
			case "json":
				return { kind: "json", value: token.value };
			case "word":
				if (token.text === GAP) return { kind: "gap" };
				if (token.text === "true") return { kind: "boolean", value: true };
				if (token.text === "false") return { kind: "boolean", value: false };
				return { kind: "word", value: token.text };
			default:
				throw new PseudocodeError(
					`A value is missing, found ${token.text || "the end"}`,
					token.line,
				);
		}
	}

	function parseBlock(): BlockNode {
		const name = next();
		if (name.kind !== "word")
			throw new PseudocodeError(
				`Expected a block, found ${name.text || "the end"}`,
				name.line,
			);
		const block: BlockNode = {
			type: name.text,
			args: [],
			statements: [],
			line: name.line,
		};

		expect("(", `after ${block.type}`);
		while (!isSymbol(peek(), ")")) {
			const arg = next();
			if (arg.kind !== "word")
				throw new PseudocodeError(
					`Expected NAME=value inside ${block.type}(...), found ${arg.text || "the end"}`,
					arg.line,
				);
			expect("=", `after ${arg.text} in ${block.type}(...)`);
			block.args.push({ name: arg.text, value: parseValue(), line: arg.line });
			if (isSymbol(peek(), ",")) next();
			else if (!isSymbol(peek(), ")"))
				throw new PseudocodeError(
					`Expected , or ) in ${block.type}(...), found ${peek().text || "the end"}`,
					peek().line,
				);
		}
		next();

		// NAME { ... } after the block: the blocks it holds
		while (peek().kind === "word" && isSymbol(peek(1), "{")) {
			const statement = next();
			next();
			block.statements.push({
				name: statement.text,
				stack: parseStack(true),
			});
			expect("}", `to close ${statement.text} of ${block.type}`);
		}
		return block;
	}

	/** Blocks under each other, until the closing brace or (at the top) a blank line */
	function parseStack(nested: boolean): StackNode {
		const stack: StackNode = [];
		while (true) {
			const token = peek();
			if (token.kind === "end" || isSymbol(token, "}")) break;
			if (!nested && stack.length && token.blankBefore) break;

			if (token.kind === "word" && token.text === GAP) {
				next();
				stack.push({ gap: true, line: token.line });
			} else {
				stack.push(parseBlock());
			}
		}
		return stack;
	}

	const stacks: StackNode[] = [];
	while (peek().kind !== "end") {
		if (isSymbol(peek(), "}"))
			throw new PseudocodeError(
				"There is a } without a matching {",
				peek().line,
			);
		stacks.push(parseStack(false));
	}
	return stacks;
}

const BARE = /^[A-Za-z_][A-Za-z0-9_.-]*$/;
const RESERVED = new Set([GAP, "true", "false"]);

/** A field value as text: bare when that can't be misread, quoted otherwise. */
export function formatFieldValue(value: unknown): string {
	if (typeof value === "number") return String(value);
	if (typeof value === "boolean") return value ? "TRUE" : "FALSE";
	if (typeof value === "string") {
		if (/^-?(\d+\.?\d*|\.\d+)$/.test(value)) return value;
		if (BARE.test(value) && !RESERVED.has(value)) return value;
		return JSON.stringify(value);
	}
	return JSON.stringify(value ?? null);
}

export function formatVariable(name: string) {
	return BARE.test(name) ? `$${name}` : `$${JSON.stringify(name)}`;
}

function formatValue(value: ValueNode, indent: string): string {
	switch (value.kind) {
		case "block":
			return formatBlock(value.block, indent);
		case "number":
			return String(value.value);
		case "string":
			return JSON.stringify(value.value);
		case "boolean":
			return String(value.value);
		case "variable":
			return formatVariable(value.name);
		case "word":
			return formatFieldValue(value.value);
		case "json":
			return JSON.stringify(value.value);
		case "gap":
			return GAP;
	}
}

function formatBlock(block: BlockNode, indent: string): string {
	const args = block.args
		.map(({ name, value }) => `${name}=${formatValue(value, indent)}`)
		.join(", ");
	const statements = block.statements
		.map(({ name, stack }) => {
			if (!stack.length) return ` ${name} { }`;
			return ` ${name} {\n${formatStack(stack, `${indent}  `)}\n${indent}}`;
		})
		.join("");
	return `${block.type}(${args})${statements}`;
}

function formatStack(stack: StackNode, indent: string): string {
	return stack
		.map((item) => indent + ("gap" in item ? GAP : formatBlock(item, indent)))
		.join("\n");
}

/** Writes stacks of blocks as pseudocode, the opposite of parseSyntax. */
export function formatSyntax(stacks: StackNode[]): string {
	return stacks.map((stack) => formatStack(stack, "")).join("\n\n");
}
