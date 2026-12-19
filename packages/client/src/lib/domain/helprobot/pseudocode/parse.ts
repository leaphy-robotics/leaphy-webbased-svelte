/**
 * Pseudocode to real blocks. Everything the help robot wants to show goes
 * through here first, so a snippet only reaches the student when each block
 * exists, is available for their robot, and fits together the way it's written.
 */
import * as Blockly from "blockly";
import {
	type BlockSchema,
	defineGapBlocks,
	GAP_STACK,
	GAP_VALUE,
	getSchema,
} from "./schema";
import {
	type BlockNode,
	PseudocodeError,
	parseSyntax,
	type StackNode,
	type ValueNode,
} from "./syntax";

type BlockState = Blockly.serialization.blocks.State;

/** Blocks ready to be loaded into a workspace, with the variables they use. */
export interface SnippetState {
	variables: { name: string; id: string }[];
	blocks: { languageVersion: 0; blocks: BlockState[] };
}

export type ParseResult =
	| {
			ok: true;
			state: SnippetState;
			gaps: number;
			types: string[];
			/** How many blocks there are, not counting plain numbers, text and gaps */
			blocks: number;
	  }
	| { ok: false; errors: string[] };

export interface ParseOptions {
	/** Block types the student can use. Leave out to accept every block that exists. */
	allowed?: Set<string>;
	/** Blocks that aren't in the student's menu until they press a button, and which one */
	behind?: Map<string, { button: string; category: string }>;
	/**
	 * Makes the list, mesh signal or class a block names, and gives its id.
	 * Leave out to accept only the ones that exist already.
	 */
	item?: (field: string, name: string) => string;
}

/** Variables get an id made from their name, so the same text always gives the same blocks. */
const variableId = (name: string) => `helprobot:${name}`;

/** The block types closest to a name that doesn't exist, to help the model correct itself. */
function suggest(type: string, candidates: Iterable<string>) {
	const words = type
		.toLowerCase()
		.split(/[_\s]+/)
		.filter(Boolean);
	return [...candidates]
		.map((candidate) => {
			const lower = candidate.toLowerCase();
			const score = words.filter((word) => lower.includes(word)).length;
			return { candidate, score };
		})
		.filter(({ score }) => score > 0)
		.sort(
			(a, b) => b.score - a.score || a.candidate.length - b.candidate.length,
		)
		.slice(0, 5)
		.map(({ candidate }) => candidate);
}

class Builder {
	errors: string[] = [];
	variables = new Map<string, string>();
	types = new Set<string>();
	gaps = 0;
	count = 0;

	constructor(private options: ParseOptions) {}

	private fail(line: number, message: string): undefined {
		this.errors.push(`Line ${line}: ${message}`);
	}

	private variable(name: string) {
		const id = variableId(name);
		this.variables.set(name, id);
		return { id };
	}

	private gap(type: string): BlockState {
		this.gaps++;
		return { type };
	}

	private field(
		block: BlockNode,
		schema: BlockSchema,
		name: string,
		value: ValueNode,
		line: number,
	): unknown {
		const field = schema.fields.find((field) => field.name === name);
		const where = `${block.type}.${name}`;

		if (value.kind === "gap") {
			return this.fail(
				line,
				`${where} is a setting on the block and can't be a gap. Choose a value and tell the student in words that they pick this themselves.`,
			);
		}
		if (value.kind === "block") {
			return this.fail(
				line,
				`${where} is a setting on the block, not a place for another block.`,
			);
		}

		if (field.kind === "variable") {
			if (value.kind === "variable") return this.variable(value.name);
			if (value.kind === "string" || value.kind === "word")
				return this.variable(value.value);
			return this.fail(line, `${where} takes a variable name.`);
		}
		if (value.kind === "variable")
			return this.fail(
				line,
				`${where} is a setting, it can't read a variable.`,
			);
		if (value.kind === "json") return value.value;

		const raw =
			value.kind === "boolean"
				? value.value
					? "TRUE"
					: "FALSE"
				: String(value.value);

		if (field.kind === "number") {
			if (Number.isNaN(Number(raw)))
				return this.fail(line, `${where} takes a number, not ${raw}.`);
			return Number(raw);
		}
		if (field.kind === "checkbox") {
			const upper = raw.toUpperCase();
			if (upper !== "TRUE" && upper !== "FALSE")
				return this.fail(line, `${where} takes TRUE or FALSE.`);
			return upper;
		}
		if (field.kind === "item" && this.options.item)
			return this.options.item(name, raw);
		if (field.kind === "item" && !field.options?.length)
			return this.fail(
				line,
				`${where} needs a ${name.toLowerCase()} that is made first, and there is none.`,
			);
		if (
			(field.kind === "dropdown" || field.kind === "item") &&
			field.options?.length
		) {
			const option =
				field.options.find(([, option]) => option === raw) ??
				field.options.find(
					([label, option]) =>
						option.toLowerCase() === raw.toLowerCase() ||
						label.toLowerCase() === raw.toLowerCase(),
				);
			if (!option) {
				const choices = field.options.map(([, option]) => option);
				return this.fail(
					line,
					`${where} can't be ${raw}. Choose one of: ${choices.slice(0, 30).join(", ")}${choices.length > 30 ? ", …" : ""}.`,
				);
			}
			return option[1];
		}
		return raw;
	}

	private value(
		parent: BlockNode,
		name: string,
		value: ValueNode,
		line: number,
	): BlockState | undefined {
		switch (value.kind) {
			case "gap":
				return this.gap(GAP_VALUE);
			case "number":
				return { type: "math_number", fields: { NUM: value.value } };
			case "string":
				return { type: "text", fields: { TEXT: value.value } };
			case "boolean":
				return {
					type: "logic_boolean",
					fields: { BOOL: value.value ? "TRUE" : "FALSE" },
				};
			case "variable":
				return {
					type: "variables_get",
					fields: { VAR: this.variable(value.name) },
				};
			case "word":
				return this.fail(
					line,
					`${parent.type}.${name} takes a block, and ${value.value} is not one. Write a block like type(...), a number, "text", true/false, or $name to read a variable.`,
				);
			case "json":
				return this.fail(
					line,
					`${parent.type}.${name} takes a block, not a list.`,
				);
			case "block": {
				const schema = getSchema(value.block.type);
				if (schema && schema.output === undefined) {
					return this.fail(
						value.block.line,
						`${value.block.type} is a block that stacks under other blocks, so it can't be plugged into ${parent.type}.${name}.`,
					);
				}
				return this.block(value.block);
			}
		}
	}

	block(node: BlockNode): BlockState | undefined {
		const schema = getSchema(node.type);
		const { allowed } = this.options;
		if (!schema) {
			const close = suggest(node.type, allowed ?? Object.keys(Blockly.Blocks));
			return this.fail(
				node.line,
				`There is no block called ${node.type}.${close.length ? ` Did you mean: ${close.join(", ")}?` : ""} Only use blocks from the list of available blocks.`,
			);
		}
		const behind = this.options.behind?.get(node.type);
		if (allowed && !allowed.has(node.type) && behind) {
			return this.fail(
				node.line,
				`The block ${node.type} is not in the student's block menu yet: it appears after they press the button ${JSON.stringify(behind.button)} in ${JSON.stringify(behind.category)}. Have them press it first, then show the blocks.`,
			);
		}
		if (allowed && !allowed.has(node.type)) {
			return this.fail(
				node.line,
				`The block ${node.type} is not available to this student right now (wrong robot, or it belongs to an extension that isn't added). Use a block from the list of available blocks.`,
			);
		}
		this.types.add(node.type);
		this.count++;

		const state: BlockState = { type: node.type };
		const fields: Record<string, unknown> = {};
		const inputs: Record<string, { block: BlockState }> = {};
		const names = new Set<string>();
		const known = [
			...schema.fields.map(({ name }) => name),
			...schema.values.map(({ name }) => name),
		];

		for (const { name, value, line } of node.args) {
			if (names.has(name)) {
				this.fail(line, `${node.type} has ${name} twice.`);
				continue;
			}
			names.add(name);

			if (name === "state") {
				if (value.kind === "json" || value.kind === "string")
					state.extraState = value.value as BlockState["extraState"];
				else this.fail(line, "state takes a {…} value.");
				continue;
			}
			if (schema.fields.some((field) => field.name === name)) {
				const result = this.field(node, schema, name, value, line);
				if (result !== undefined) fields[name] = result;
				continue;
			}
			if (!schema.dynamic && !schema.values.some((v) => v.name === name)) {
				this.fail(
					line,
					`${node.type} has nothing called ${name}. ${known.length ? `It has: ${known.join(", ")}.` : "It takes no arguments."}`,
				);
				continue;
			}
			const child = this.value(node, name, value, line);
			if (child) inputs[name] = { block: child };
		}

		for (const { name, stack } of node.statements) {
			if (names.has(name)) {
				this.fail(node.line, `${node.type} has ${name} twice.`);
				continue;
			}
			names.add(name);
			if (!schema.dynamic && !schema.statements.includes(name)) {
				this.fail(
					node.line,
					`${node.type} can't hold blocks in ${name} { }. ${schema.statements.length ? `Use: ${schema.statements.join(", ")}.` : "It holds no blocks."}`,
				);
				continue;
			}
			const child = this.stack(stack, false);
			if (child) inputs[name] = { block: child };
		}

		// The number of else-ifs and the else of an if block follow from what is written
		if (node.type === "controls_if") {
			const numbers = [...names]
				.map((name) => /^(?:IF|DO)(\d+)$/.exec(name)?.[1])
				.filter(Boolean)
				.map(Number);
			const elseIfCount = Math.max(0, ...numbers);
			if (elseIfCount && !names.has("IF0") && !names.has("DO0"))
				return this.fail(
					node.line,
					"Every controls_if starts with IF0 and DO0. IF1 and DO1 are the else-if of that same block: write them in one controls_if, or use IF0 and DO0 for a separate one.",
				);
			const hasElse = names.has("ELSE");
			if (elseIfCount || hasElse)
				state.extraState = {
					...(elseIfCount ? { elseIfCount } : {}),
					...(hasElse ? { hasElse } : {}),
				};
		}

		if (Object.keys(fields).length) state.fields = fields;
		if (Object.keys(inputs).length) state.inputs = inputs;
		return state;
	}

	/** Blocks under each other become one block with the rest hanging from it. */
	stack(stack: StackNode, top: boolean): BlockState | undefined {
		const states: BlockState[] = [];
		let ok = true;

		stack.forEach((item, index) => {
			if ("gap" in item) {
				states.push(this.gap(GAP_STACK));
				return;
			}

			const schema = getSchema(item.type);
			const state = this.block(item);
			if (!state || !schema) {
				ok = false;
				return;
			}

			const alone = stack.length === 1;
			if (schema.output !== undefined && !(top && alone)) {
				this.fail(
					item.line,
					`${item.type} gives a value, so it has to be plugged into another block (NAME=${item.type}(...)), not stacked.`,
				);
				ok = false;
			} else if (schema.hat && !(top && index === 0)) {
				this.fail(
					item.line,
					`${item.type} starts a stack: nothing can be above it and it can't be inside another block.`,
				);
				ok = false;
			} else if (schema.last && index < stack.length - 1) {
				this.fail(item.line, `No block can come after ${item.type}.`);
				ok = false;
			}
			states.push(state);
		});

		if (!ok || !states.length) return undefined;
		for (let i = states.length - 2; i >= 0; i--)
			states[i].next = { block: states[i + 1] };
		return states[0];
	}
}

/**
 * Reads pseudocode and returns blocks, or what is wrong with it. The errors are
 * written for the model, so it can fix the snippet and try again.
 */
export function parsePseudocode(
	source: string,
	options: ParseOptions = {},
): ParseResult {
	defineGapBlocks();

	let stacks: StackNode[];
	try {
		stacks = parseSyntax(source);
	} catch (error) {
		if (error instanceof PseudocodeError) {
			return { ok: false, errors: [error.message] };
		}
		throw error;
	}
	if (!stacks.length) return { ok: false, errors: ["There are no blocks."] };

	// Value blocks written under each other can't be a stack: each stands on its own
	stacks = stacks.flatMap((stack) =>
		stack.length > 1 &&
		stack.some(
			(item) => !("gap" in item) && getSchema(item.type)?.output !== undefined,
		)
			? stack.map((item) => [item])
			: [stack],
	);

	const builder = new Builder(options);
	const blocks = stacks
		.map((stack) => builder.stack(stack, true))
		.filter(Boolean);
	if (builder.errors.length) return { ok: false, errors: builder.errors };

	const state: SnippetState = {
		variables: [...builder.variables].map(([name, id]) => ({ name, id })),
		blocks: { languageVersion: 0, blocks },
	};

	// The last word is Blockly's: build the blocks for real, off screen
	const error = tryLoad(state);
	if (error) return { ok: false, errors: [error] };

	return {
		ok: true,
		state,
		gaps: builder.gaps,
		types: [...builder.types],
		blocks: builder.count,
	};
}

/**
 * Puts blocks and their variables into a workspace. Deliberately not Blockly's
 * own "load a whole workspace": that also resets everything else a project
 * saves (which extensions are added, the debugging switch, lists, signals), and
 * those are shared by the whole app, so loading a snippet would wipe the
 * student's settings.
 */
export function loadBlocks(state: SnippetState, workspace: Blockly.Workspace) {
	const variables = workspace.getVariableMap();
	for (const { name, id } of state.variables) {
		if (!variables.getVariableById(id) && !variables.getVariable(name))
			variables.createVariable(name, "", id);
	}
	for (const block of state.blocks.blocks)
		Blockly.serialization.blocks.append(block, workspace);
}

/** Loads blocks into a workspace that is never shown. Throws when they don't fit together. */
export function loadHeadless(state: SnippetState): Blockly.Workspace {
	const workspace = new Blockly.Workspace();
	Blockly.Events.disable();
	try {
		loadBlocks(state, workspace);
	} catch (error) {
		workspace.dispose();
		throw error;
	} finally {
		Blockly.Events.enable();
	}
	return workspace;
}

function tryLoad(state: SnippetState): string | undefined {
	try {
		loadHeadless(state).dispose();
		return undefined;
	} catch (error) {
		const message = error instanceof Error ? error.message : String(error);
		return `These blocks don't fit together: ${message}`;
	}
}
