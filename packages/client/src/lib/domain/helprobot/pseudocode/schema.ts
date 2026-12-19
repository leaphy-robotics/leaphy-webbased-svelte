/**
 * What every block looks like to the help robot: its fields, its inputs and the
 * words on it. This is read from the real blocks by building each one once on a
 * scratch workspace, so it always matches what the student sees, in their language.
 */
import { arduino, python } from "@leaphy-robotics/leaphy-blocks";
import * as Blockly from "blockly";
import { Order } from "blockly/python";

export interface FieldSchema {
	name: string;
	/** "item" is a menu of things the project makes itself: lists, mesh signals, classes */
	kind:
		| "dropdown"
		| "item"
		| "number"
		| "text"
		| "variable"
		| "checkbox"
		| "other";
	/** For dropdowns: [words shown, value] */
	options?: [string, string][];
}

export interface BlockSchema {
	type: string;
	fields: FieldSchema[];
	values: { name: string; check: string[] | null }[];
	statements: string[];
	/** What the block gives back when it is a value block, undefined when it stacks */
	output: string[] | null | undefined;
	/** Starts a stack: nothing can go above it */
	hat: boolean;
	/** Can't be followed by another block */
	last: boolean;
	/** Its inputs change with its settings (if/else, subprogram calls), so other names can be valid too */
	dynamic: boolean;
	/** The words on the block, with [NAME] where a field or input sits */
	label: string;
}

/** A spot the student fills in, used in snippets the help robot shows. */
export const GAP_VALUE = "helprobot_gap";
export const GAP_STACK = "helprobot_gap_stack";

let gapsDefined = false;
/**
 * Gap blocks are never in the toolbox, but they can be in a project: a lesson
 * can hand out blocks with a spot to fill in. They have no code.
 */
export function defineGapBlocks() {
	if (gapsDefined) return;
	gapsDefined = true;
	Blockly.defineBlocksWithJsonArray([
		{
			type: GAP_VALUE,
			message0: "?",
			output: null,
			colour: "#8a9aa3",
		},
		{
			type: GAP_STACK,
			message0: "?  %1",
			args0: [{ type: "field_label", name: "HINT", text: "" }],
			previousStatement: null,
			nextStatement: null,
			colour: "#8a9aa3",
		},
	]);
	arduino.forBlock[GAP_VALUE] = () => ["0", arduino.ORDER_ATOMIC];
	arduino.forBlock[GAP_STACK] = () => "";
	python.forBlock[GAP_VALUE] = () => ["0", Order.ATOMIC];
	python.forBlock[GAP_STACK] = () => "";
}

let scratch: Blockly.Workspace | undefined;
const cache = new Map<string, BlockSchema | null>();

let cacheKey = "";
/**
 * The words on blocks change with the language and the pins with the robot:
 * what was read for another key (language, robot and who asks) is forgotten.
 */
export function useSchemas(key: string) {
	if (key === cacheKey) return;
	cacheKey = key;
	cache.clear();
	scratch?.dispose();
	scratch = undefined;
}

/** Item menus end with "rename" and "delete" entries: actions, not values. */
const ITEM_ACTIONS = new Set(["RENAME_CURRENT", "DELETE_CURRENT"]);

/** Whether a field picks one of the lists, mesh signals or classes the project made. */
export function isItemField(field: Blockly.Field | null) {
	if (!(field instanceof Blockly.FieldDropdown)) return false;
	try {
		return field
			.getOptions(true)
			.some((option) => Array.isArray(option) && ITEM_ACTIONS.has(option[1]));
	} catch {
		return false;
	}
}

function fieldSchema(field: Blockly.Field): FieldSchema {
	const name = field.name as string;
	if (field instanceof Blockly.FieldVariable) return { name, kind: "variable" };
	if (isItemField(field)) {
		const dropdown = field as Blockly.FieldDropdown;
		return {
			name,
			kind: "item",
			// Read when asked: the project makes and deletes these while the schema is kept
			get options() {
				return dropdown
					.getOptions(false)
					.filter(
						(option): option is [string, string] =>
							Array.isArray(option) && !ITEM_ACTIONS.has(option[1]),
					);
			},
		};
	}
	if (field instanceof Blockly.FieldDropdown) {
		let options: [string, string][] = [];
		try {
			options = field
				.getOptions(false)
				.filter((option): option is [string, string] => Array.isArray(option))
				.map(([label, value]) => [
					typeof label === "string" ? label : value,
					value,
				]);
		} catch {
			// A menu that needs the real workspace: any value is accepted
		}
		return { name, kind: "dropdown", options };
	}
	if (field instanceof Blockly.FieldNumber) return { name, kind: "number" };
	if (field instanceof Blockly.FieldTextInput) return { name, kind: "text" };
	if (field instanceof Blockly.FieldCheckbox) return { name, kind: "checkbox" };
	return { name, kind: "other" };
}

/** The shape of a block type, or null when there is no such block. */
export function getSchema(type: string): BlockSchema | null {
	if (cache.has(type)) return cache.get(type);
	if (!Blockly.Blocks[type]) {
		cache.set(type, null);
		return null;
	}

	scratch ??= new Blockly.Workspace();
	const variables = scratch.getVariableMap();
	let schema: BlockSchema | null = null;

	Blockly.Events.disable();
	try {
		const block = scratch.newBlock(type);
		const fields: FieldSchema[] = [];
		const values: BlockSchema["values"] = [];
		const statements: string[] = [];
		const label: string[] = [];

		for (const input of block.inputList) {
			for (const field of input.fieldRow) {
				if (field.name && field.isSerializable()) {
					fields.push(fieldSchema(field));
					label.push(`[${field.name}]`);
				} else {
					const text = field.getText().trim();
					if (text) label.push(text);
				}
			}
			if (!input.connection) continue;
			if (input.type === Blockly.inputs.inputTypes.VALUE) {
				values.push({ name: input.name, check: input.connection.getCheck() });
				label.push(`[${input.name}]`);
			} else if (input.type === Blockly.inputs.inputTypes.STATEMENT) {
				statements.push(input.name);
				label.push(`{${input.name}}`);
			}
		}

		schema = {
			type,
			fields,
			values,
			statements,
			output: block.outputConnection
				? block.outputConnection.getCheck()
				: undefined,
			hat: !block.outputConnection && !block.previousConnection,
			last: !block.outputConnection && !block.nextConnection,
			dynamic:
				typeof block.saveExtraState === "function" ||
				typeof block.mutationToDom === "function",
			label: label.join(" "),
		};
		block.dispose(false);
	} catch {
		schema = null;
	} finally {
		// Some blocks make a variable for themselves when they are built
		for (const variable of variables.getAllVariables())
			variables.deleteVariable(variable);
		Blockly.Events.enable();
	}

	cache.set(type, schema);
	return schema;
}

/** Shortens long runs of numbers: 2,3,4,5,A0 becomes 2..5|A0 */
function compactOptions(options: [string, string][]) {
	const parts: string[] = [];
	let run: number[] = [];
	const flush = () => {
		if (run.length > 2) parts.push(`${run[0]}..${run.at(-1)}`);
		else parts.push(...run.map(String));
		run = [];
	};

	for (const [label, value] of options) {
		const number = /^\d+$/.test(value) ? Number(value) : undefined;
		if (number !== undefined && label === value) {
			if (run.length && number !== run.at(-1) + 1) flush();
			run.push(number);
			continue;
		}
		flush();
		const bare = /^[A-Za-z_][A-Za-z0-9_.-]*$/.test(value)
			? value
			: JSON.stringify(value);
		const named =
			label.toLowerCase() !== value.toLowerCase() && label.length <= 24;
		parts.push(named ? `${bare} ${JSON.stringify(label)}` : bare);
	}
	flush();

	if (parts.length > 14) return `${parts.slice(0, 12).join("|")}|…`;
	return parts.join("|");
}

const checkName = (check: string[] | null) => check?.join("/") || "any";

/**
 * One line that tells the help robot how to write a block and what it says:
 *   leaphy_sonar_read(TRIG_PIN=<2..19>, ECHO_PIN=<2..19>) -> Number  "Get distance Trig [TRIG_PIN] Echo [ECHO_PIN]"
 */
export function describeBlock(schema: BlockSchema, note?: string): string {
	const args = [
		...schema.fields.map((field) => {
			switch (field.kind) {
				case "dropdown":
					return `${field.name}=<${field.options?.length ? compactOptions(field.options) : "choice"}>`;
				case "checkbox":
					return `${field.name}=<TRUE|FALSE>`;
				case "variable":
					return `${field.name}=<variable name>`;
				case "item":
					return `${field.name}=<${field.name.toLowerCase()} name>`;
				case "number":
					return `${field.name}=<number>`;
				case "text":
					return `${field.name}=<text>`;
				default:
					return `${field.name}=<value>`;
			}
		}),
		...schema.values.map(({ name, check }) => `${name}=<${checkName(check)}>`),
	].join(", ");

	const statements = schema.statements.map((name) => ` ${name} { }`).join("");
	const kind =
		schema.output !== undefined
			? ` -> ${checkName(schema.output)}`
			: schema.hat
				? "  (starts a stack)"
				: "";
	const extra = note ? `  // ${note}` : "";
	return `${schema.type}(${args})${statements}${kind}  ${JSON.stringify(schema.label)}${extra}`;
}
