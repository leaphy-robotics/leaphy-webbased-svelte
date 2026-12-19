/**
 * Real blocks to pseudocode: how the help robot reads the student's program.
 * The text it gives parses back into the same blocks (see parse.ts).
 */
import * as Blockly from "blockly";
import { GAP_STACK, GAP_VALUE, isItemField } from "./schema";
import {
	type BlockNode,
	formatSyntax,
	type StackNode,
	type ValueNode,
} from "./syntax";

export interface SerializeOptions {
	/** A block to point out, with the words to put next to it */
	mark?: { block: Blockly.Block; note: string };
	/** Words for stacks that don't hang under the start block and so never run */
	looseNote?: string;
}

function fieldValue(
	block: Blockly.Block,
	name: string,
	saved: unknown,
): ValueNode {
	// Variables are saved by id; the help robot knows them by name
	if (saved && typeof saved === "object" && "id" in saved) {
		const variable = block.workspace
			.getVariableMap()
			.getVariableById((saved as { id: string }).id);
		return {
			kind: "word",
			value: variable?.getName() ?? block.getField(name)?.getText() ?? "",
		};
	}
	// Lists, mesh signals and classes too: their ids mean nothing to a reader
	const field = block.getField(name);
	if (typeof saved === "string" && isItemField(field))
		return { kind: "word", value: field.getText() };
	if (typeof saved === "number") return { kind: "number", value: saved };
	if (typeof saved === "string") return { kind: "word", value: saved };
	if (typeof saved === "boolean")
		return { kind: "word", value: saved ? "TRUE" : "FALSE" };
	return { kind: "json", value: saved };
}

/** Numbers, text, yes/no and variables are written short, the way they'd be typed. */
function shortValue(block: Blockly.Block): ValueNode {
	switch (block.type) {
		case GAP_VALUE:
			return { kind: "gap" };
		case "math_number": {
			const value = Number(block.getFieldValue("NUM"));
			if (!Number.isNaN(value)) return { kind: "number", value };
			break;
		}
		case "text":
			return { kind: "string", value: block.getFieldValue("TEXT") ?? "" };
		case "logic_boolean":
			return { kind: "boolean", value: block.getFieldValue("BOOL") === "TRUE" };
		case "variables_get":
			return {
				kind: "variable",
				name: block.getField("VAR")?.getText() ?? "",
			};
	}
	return { kind: "block", block: blockToNode(block) };
}

/**
 * A subprogram's parameters are variables, saved with their id. Written by
 * name instead (an id means nothing to a reader); loading finds the variable
 * by its name.
 */
function withoutIds(state: unknown) {
	if (!state || typeof state !== "object" || !("params" in state)) return state;
	const { params } = state as { params: unknown };
	if (!Array.isArray(params)) return state;
	return {
		...state,
		params: params.map((param) =>
			param && typeof param === "object" && "name" in param
				? { ...param, id: param.name }
				: param,
		),
	};
}

export function blockToNode(block: Blockly.Block): BlockNode {
	const saved = Blockly.serialization.blocks.save(block, {
		addCoordinates: false,
		addInputBlocks: false,
		addNextBlocks: false,
		saveIds: false,
	});
	const node: BlockNode = {
		type: block.type,
		args: [],
		statements: [],
		line: 0,
	};

	for (const input of block.inputList) {
		for (const field of input.fieldRow) {
			if (!field.name || !saved?.fields || !(field.name in saved.fields))
				continue;
			node.args.push({
				name: field.name,
				value: fieldValue(block, field.name, saved.fields[field.name]),
				line: 0,
			});
		}
		if (!input.connection) continue;

		const target = input.connection.targetBlock();
		if (input.type === Blockly.inputs.inputTypes.VALUE) {
			node.args.push({
				name: input.name,
				value: target ? shortValue(target) : { kind: "gap" },
				line: 0,
			});
		} else if (input.type === Blockly.inputs.inputTypes.STATEMENT) {
			node.statements.push({ name: input.name, stack: stackOf(target) });
		}
	}

	// An if block's shape can be read from its inputs; other blocks carry their state along
	if (saved?.extraState !== undefined && block.type !== "controls_if") {
		node.args.push({
			name: "state",
			value:
				typeof saved.extraState === "string"
					? { kind: "string", value: saved.extraState }
					: { kind: "json", value: withoutIds(saved.extraState) },
			line: 0,
		});
	}
	return node;
}

function stackOf(first: Blockly.Block | null): StackNode {
	const stack: StackNode = [];
	for (let block = first; block; block = block.getNextBlock()) {
		if (block.type === GAP_STACK) stack.push({ gap: true, line: 0 });
		else stack.push(blockToNode(block));
	}
	return stack;
}

/** The whole program: every stack on the workspace, top to bottom. */
export function serializeWorkspace(
	workspace: Blockly.Workspace,
	options: SerializeOptions = {},
): string {
	const parts: string[] = [];

	for (const top of workspace.getTopBlocks(true)) {
		if (top.isInsertionMarker()) continue;

		const notes: string[] = [];
		const stack = stackOf(top);
		const isValue = !!top.outputConnection;
		if (top.type !== "leaphy_start" && options.looseNote) {
			const starts =
				!top.previousConnection && !top.outputConnection && !isValue;
			// Subprograms and event blocks start their own stack, the rest is loose
			if (!starts) notes.push(options.looseNote);
		}

		const { mark } = options;
		if (mark && top.getDescendants(false).includes(mark.block)) {
			notes.push(
				mark.block === top
					? mark.note
					: `${mark.note}: the ${mark.block.type} block in this stack (${formatSyntax(
							[[blockToNode(mark.block)]],
						)
							.split("\n")[0]
							.slice(0, 120)})`,
			);
		}

		const text = isValue
			? formatSyntax([[blockToNode(top)]])
			: formatSyntax([stack]);
		parts.push([...notes.map((note) => `# ${note}`), text].join("\n"));
	}
	return parts.join("\n\n");
}

/** The program for a reader that isn't in the editor: it says which blocks never run. */
export function describeProgram(
	workspace: Blockly.Workspace,
	mark?: SerializeOptions["mark"],
): string {
	return serializeWorkspace(workspace, {
		looseNote:
			"These blocks are not attached under the start block, so they never run",
		mark,
	});
}

/** A single block with everything plugged into it, but not the blocks under it. */
export function serializeBlock(block: Blockly.Block): string {
	return formatSyntax([[blockToNode(block)]]);
}
