/**
 * Every block the student can use right now, for their robot and the extensions
 * they added. The help robot may only show blocks from this list.
 */
import { blocks, CATEGORIES } from "@leaphy-robotics/leaphy-blocks";
import * as Blockly from "blockly";
import { TEACHABLE_BLOCKS } from "$domain/blockly/blockly";
import Extensions, {
	isExtensionEnabled,
} from "$domain/blockly/extensions.svelte";
import toolbox from "$domain/blockly/toolbox";
import { inFilter, type RobotDevice } from "$domain/robots";
import { describeBlock, getSchema } from "./schema";

/** Written by hand for the few blocks whose shape can't be read from the block itself. */
const NOTES: Record<string, string> = {
	controls_if:
		"add IF1=…/DO1 { }, IF2=…/DO2 { } for else-ifs and ELSE { } for an else",
	procedures_defnoreturn:
		'a subprogram; parameters via state={"params":[{"name":"x","id":"x"}]}',
	procedures_callnoreturn:
		'runs a subprogram: state={"name":"its name","params":["x"]}, arguments as ARG0=…, ARG1=…',
	procedures_callreturn:
		'runs a subprogram that gives a value: state={"name":"its name","params":[]}',
};

/** What the block's own author wrote about it: what it's for and what it needs */
const HELP = new Map<string, string>(
	blocks
		.filter((block) => block.aiHelp)
		.map((block) => [block.type, block.aiHelp.replace(/\s+/g, " ").trim()]),
);

/** Blocks the short forms (10, "text", true, $name) stand for. Always usable. */
const BASICS = ["math_number", "text", "logic_boolean", "variables_get"];

/** What each toolbox button does, by its callback key */
const BUTTONS: Record<string, string> = {
	CREATE_VARIABLE: "makes a variable; it asks for a name",
	create_list: "makes a list; it asks for a name",
	create_signal:
		"makes a signal that robots can send each other; it asks for a name",
	add_class:
		"adds a class, something the model learns to recognise; it asks for a name",
	teachable_machine_open:
		"opens Teachable Machine, where a sound model is recorded and trained",
	ble_connect:
		"connects to the robot over Bluetooth, once the program is uploaded",
};

/**
 * Blocks that only show up in a category after its button has been used: there
 * has to be a variable, list, signal or class (or a trained model) to pick.
 * The variables are Blockly's own category. A function, because the toolbox
 * modules it reads from load after this one.
 */
const behindButton = (
	custom: string,
): { button: string; unlock: string; types: string[] } | undefined =>
	({
		VARIABLE: {
			button: "CREATE_VARIABLE",
			unlock: "gives a name",
			types: ["variables_set", "math_change", "variables_get"],
		},
		LISTS: {
			button: "create_list",
			unlock: "gives a name",
			types: blockTypes(CATEGORIES.LIST_BLOCKS),
		},
		MESH: {
			button: "create_signal",
			unlock: "gives a name",
			types: blockTypes(CATEGORIES.MESH_SIGNAL_BLOCKS),
		},
		ML: {
			button: "add_class",
			unlock: "gives a name",
			types: blockTypes(CATEGORIES.ML_CLASS_BLOCKS),
		},
		TEACHABLE_MACHINE: {
			button: "teachable_machine_open",
			unlock: "trains a sound model",
			types: blockTypes(TEACHABLE_BLOCKS),
		},
	})[custom];

function blockTypes(items: { kind: string; type?: string }[]) {
	return items.flatMap((item) => (item.type ? [item.type] : []));
}

export interface CatalogButton {
	/** The words on the button, in the student's language */
	text: string;
	does: string;
}

export interface CatalogGroup {
	id: string;
	/** The category's name in the toolbox, in the student's language */
	name: string;
	types: string[];
	buttons: CatalogButton[];
	/** Blocks of this category that only appear after a button is pressed */
	hidden?: { button: CatalogButton; unlock: string; types: string[] };
	/** Said next to the heading, such as which extension the blocks need */
	note?: string;
}

/** The toolbox categories this robot has, with these extensions added */
const categoriesFor = (robot: RobotDevice, enabled: string[]) =>
	toolbox.filter(
		(category) =>
			category.id !== "l_search" &&
			(!category.robots || inFilter(robot, category.robots)) &&
			isExtensionEnabled(enabled, category.id),
	);

interface CategoryContents {
	types: string[];
	buttons: { text: string; key: string }[];
}

/** One item of a category made by code: JSON, or XML from Blockly's own categories */
function readItem(item: unknown) {
	if (item instanceof Element) {
		const kind = item.tagName.toLowerCase();
		return {
			kind,
			type: item.getAttribute("type") ?? undefined,
			text: item.getAttribute("text") ?? undefined,
			key:
				item.getAttribute("callbackKey") ??
				item.getAttribute("callbackkey") ??
				undefined,
		};
	}
	if (!item || typeof item !== "object" || !("kind" in item)) return undefined;
	const info = item as Record<string, unknown>;
	const text = (value: unknown) =>
		typeof value === "string" ? value : undefined;
	return {
		kind: String(info.kind).toLowerCase(),
		type: text(info.type),
		text: text(info.text),
		key: text(info.callbackkey) ?? text(info.callbackKey),
	};
}

function categoryContents(
	category: (typeof toolbox)[number],
	robot: RobotDevice,
	workspace: Blockly.WorkspaceSvg | undefined,
): CategoryContents {
	if ("groups" in category && category.groups) {
		const types = category.groups.flatMap((group) =>
			group.blocks
				.filter((block) =>
					"robots" in block && block.robots
						? inFilter(robot, block.robots)
						: true,
				)
				.map((block) => block.type),
		);
		return { types, buttons: [] };
	}
	if (!("custom" in category) || !category.custom || !workspace)
		return { types: [], buttons: [] };

	// Categories that are filled in by code: variables, lists, subprograms, …
	const contents: CategoryContents = { types: [], buttons: [] };
	try {
		const items = workspace.getToolboxCategoryCallback(category.custom)?.(
			workspace,
		);
		if (!Array.isArray(items)) return contents;
		for (const item of items.map(readItem)) {
			if (item?.kind === "block" && item.type) contents.types.push(item.type);
			if (item?.kind === "button" && item.text && item.key)
				contents.buttons.push({
					text: Blockly.utils.parsing.replaceMessageReferences(item.text),
					key: item.key,
				});
		}
	} catch {
		// A category that can't be read has nothing to offer
	}
	return contents;
}

const categoryTypes = (
	category: (typeof toolbox)[number],
	robot: RobotDevice,
	workspace: Blockly.WorkspaceSvg | undefined,
) => categoryContents(category, robot, workspace).types;

/**
 * The blocks in the toolbox of this robot, grouped the way the toolbox is.
 * `enabled` are the extensions that count as added: the student's own unless
 * said otherwise.
 */
export function listAvailableBlocks(
	robot: RobotDevice,
	workspace: Blockly.WorkspaceSvg | undefined,
	enabled: string[] = Extensions.enabled,
): CatalogGroup[] {
	const seen = new Set<string>();
	const groups: CatalogGroup[] = [];

	for (const category of categoriesFor(robot, enabled)) {
		const contents = categoryContents(category, robot, workspace);
		const types: string[] = [];
		for (const type of contents.types) {
			if (seen.has(type) || !getSchema(type)) continue;
			seen.add(type);
			types.push(type);
		}

		const buttons = contents.buttons.map(({ text, key }) => ({
			text,
			does: BUTTONS[key] ?? "",
			key,
		}));
		const behind =
			"custom" in category && category.custom
				? behindButton(category.custom)
				: undefined;
		const button = buttons.find(({ key }) => key === behind?.button);
		const hidden =
			(button &&
				behind?.types.filter((type) => !seen.has(type) && !!getSchema(type))) ??
			[];
		for (const type of hidden) seen.add(type);

		if (!types.length && !buttons.length) continue;
		groups.push({
			id: category.id.replace("%robot%", robot.id).replace(/^l_/, ""),
			name: Blockly.utils.parsing.replaceMessageReferences(category.name),
			types,
			buttons: buttons.map(({ text, does }) => ({ text, does })),
			...(hidden.length && button
				? {
						hidden: {
							button: { text: button.text, does: button.does },
							unlock: behind.unlock,
							types: hidden,
						},
					}
				: {}),
		});
	}

	// What is already in the program can be used too, wherever it came from
	const extra = [
		...BASICS,
		...(workspace?.getAllBlocks(false).map((block) => block.type) ?? []),
	].filter((type) => !seen.has(type) && getSchema(type));
	if (extra.length)
		groups.push({
			id: "other",
			name: "",
			types: [...new Set(extra)],
			buttons: [],
		});

	return groups;
}

/** The blocks that can be used now: not the ones still behind a button. */
export function allowedTypes(groups: CatalogGroup[]) {
	return new Set(groups.flatMap((group) => group.types));
}

/** For each block that is still behind a button: which button, in which category. */
export function blocksBehindButtons(groups: CatalogGroup[]) {
	const behind = new Map<string, { button: string; category: string }>();
	for (const { hidden, name } of groups)
		for (const type of hidden?.types ?? [])
			behind.set(type, { button: hidden.button.text, category: name });
	return behind;
}

const describeTypes = (types: string[]) =>
	types
		.map((type) =>
			describeBlock(getSchema(type), NOTES[type] ?? HELP.get(type)),
		)
		.join("\n");

/** The list as text: one line per block, grouped the way the toolbox is. */
export function describeCatalog(groups: CatalogGroup[]): string {
	return groups
		.map(({ id, name, types, buttons, hidden, note }) =>
			[
				`## ${id}${name ? ` ${JSON.stringify(name)}` : ""}${note ? ` (${note})` : ""}`,
				...buttons.map(
					({ text, does }) =>
						`Button ${JSON.stringify(text)}${does ? `: ${does}` : ""}`,
				),
				...(types.length ? [describeTypes(types)] : []),
				...(hidden
					? [
							`Not in the menu yet: these appear after the student presses ${JSON.stringify(hidden.button.text)} and ${hidden.unlock}.`,
							describeTypes(hidden.types),
						]
					: []),
			].join("\n"),
		)
		.join("\n\n");
}

export interface BlockLocation {
	/** The toolbox category, as the toolbox itself knows it */
	id: string;
	name: string;
	colour: string;
}

/**
 * Where in the toolbox the student finds these blocks: the first category that
 * has each one. Lets a snippet say "look under Sensors" and open it on a click.
 */
export function locateBlocks(
	types: string[],
	robot: RobotDevice,
	workspace: Blockly.WorkspaceSvg | undefined,
): BlockLocation[] {
	const wanted = new Set(types);
	const locations: BlockLocation[] = [];

	for (const category of categoriesFor(robot, Extensions.enabled)) {
		const found = categoryTypes(category, robot, workspace).filter((type) =>
			wanted.has(type),
		);
		if (!found.length) continue;
		for (const type of found) wanted.delete(type);

		const style = workspace?.getTheme().categoryStyles[category.style];
		locations.push({
			id: category.id.replace("%robot%", robot.id),
			name: Blockly.utils.parsing.replaceMessageReferences(category.name),
			colour: style?.colour ?? "var(--dominant)",
		});
	}
	return locations;
}
