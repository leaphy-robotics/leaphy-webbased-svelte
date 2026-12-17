/**
 * Every block the student can use right now, for their robot and the extensions
 * they added. The help robot may only show blocks from this list.
 */
import { blocks } from "@leaphy-robotics/leaphy-blocks";
import type * as Blockly from "blockly";
import * as BlocklyNS from "blockly";
import Extensions from "$domain/blockly/extensions.svelte";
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
const BASICS = [
	"math_number",
	"text",
	"logic_boolean",
	"variables_get",
	"variables_set",
	"math_change",
];

interface CatalogGroup {
	id: string;
	types: string[];
}

function categoryTypes(
	category: (typeof toolbox)[number],
	robot: RobotDevice,
	workspace: Blockly.WorkspaceSvg | undefined,
): string[] {
	if ("groups" in category && category.groups) {
		return category.groups.flatMap((group) =>
			group.blocks
				.filter((block) =>
					"robots" in block && block.robots
						? inFilter(robot, block.robots)
						: true,
				)
				.map((block) => block.type),
		);
	}
	if (!("custom" in category) || !category.custom || !workspace) return [];

	// Categories that are filled in by code: variables, lists, subprograms, …
	try {
		const contents = workspace.getToolboxCategoryCallback(category.custom)?.(
			workspace,
		);
		if (!Array.isArray(contents)) return [];
		return contents
			.filter(
				(item): item is Blockly.utils.toolbox.BlockInfo =>
					"kind" in item &&
					String(item.kind).toLowerCase() === "block" &&
					"type" in item &&
					typeof item.type === "string",
			)
			.map((item) => item.type);
	} catch {
		return [];
	}
}

export function listAvailableBlocks(
	robot: RobotDevice,
	workspace: Blockly.WorkspaceSvg | undefined,
): CatalogGroup[] {
	const seen = new Set<string>();
	const groups: CatalogGroup[] = [];

	for (const category of toolbox) {
		if (category.id === "l_search") continue;
		if (category.robots && !inFilter(robot, category.robots)) continue;
		if (!Extensions.isEnabled(category.id)) continue;

		const types: string[] = [];
		for (const type of categoryTypes(category, robot, workspace)) {
			if (seen.has(type) || !getSchema(type)) continue;
			seen.add(type);
			types.push(type);
		}
		if (types.length)
			groups.push({ id: category.id.replace(/^l_/, ""), types });
	}

	// What is already in the program can be used too, wherever it came from
	const extra = [
		...BASICS,
		...(workspace?.getAllBlocks(false).map((block) => block.type) ?? []),
	].filter((type) => !seen.has(type) && getSchema(type));
	if (extra.length) groups.push({ id: "other", types: [...new Set(extra)] });

	return groups;
}

export function allowedTypes(groups: CatalogGroup[]) {
	return new Set(groups.flatMap((group) => group.types));
}

/** The list as text: one line per block, grouped the way the toolbox is. */
export function describeCatalog(groups: CatalogGroup[]): string {
	return groups
		.map(
			({ id, types }) =>
				`## ${id}\n${types.map((type) => describeBlock(getSchema(type), NOTES[type] ?? HELP.get(type))).join("\n")}`,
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

	for (const category of toolbox) {
		if (category.id === "l_search" || !wanted.size) continue;
		if (category.robots && !inFilter(robot, category.robots)) continue;
		if (!Extensions.isEnabled(category.id)) continue;

		const found = categoryTypes(category, robot, workspace).filter((type) =>
			wanted.has(type),
		);
		if (!found.length) continue;
		for (const type of found) wanted.delete(type);

		const style = workspace?.getTheme().categoryStyles[category.style];
		locations.push({
			id: category.id.replace("%robot%", robot.id),
			name: BlocklyNS.utils.parsing.replaceMessageReferences(category.name),
			colour: style?.colour ?? "var(--dominant)",
		});
	}
	return locations;
}
