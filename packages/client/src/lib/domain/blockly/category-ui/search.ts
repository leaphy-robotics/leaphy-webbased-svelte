import type { utils } from "blockly";
import {
	BlockSvg,
	Events,
	getMainWorkspace,
	Msg,
	type WorkspaceSvg,
} from "blockly/core";
import type { BlockDefinition } from "blockly/core/blocks";
import { _ } from "svelte-i18n";
import Extensions from "$domain/blockly/extensions.svelte";
import { serializeBlock } from "$domain/blockly/pseudo";
import toolbox from "$domain/blockly/toolbox";
import { inFilter } from "$domain/robots";
import BlocklyState from "$state/blockly.svelte";
import WorkspaceState from "$state/workspace.svelte";

export function getAllBlocks(workspace = BlocklyState.workspace) {
	const contents = toolbox
		.filter((category) => category.id !== "l_search")
		.filter(({ robots }) =>
			robots ? inFilter(WorkspaceState.robot, robots) : true,
		)
		.filter((category) => Extensions.isEnabled(category.id))
		.flatMap((category) => {
			if (category.custom) {
				const callback = workspace.getToolboxCategoryCallback(category.custom);
				if (!callback) return null;

				return callback(workspace) as utils.toolbox.FlyoutItemInfoArray;
			}
			if (!category.groups) return null;
			return category.groups.flatMap((group) =>
				group.blocks.map((block) => ({
					kind: "block",
					...block,
				})),
			);
		})
		.filter((block) => block.kind === "block" && "type" in block);

	// Add blocks to a map to avoid duplicates
	const blocks = new Map<string, BlockDefinition>();
	for (const block of contents) {
		blocks.set(block.type, block);
	}

	return Array.from(blocks.values());
}

const input = document.createElement("input");
input.type = "text";
input.autocomplete = "off";

_.subscribe((translate) => {
	try {
		input.placeholder = translate("SEARCH_PLACEHOLDER");
		input.setAttribute("aria-label", translate("SEARCH_PLACEHOLDER"));
	} catch {
		// Translations aren't loaded yet; the next update sets it.
	}
});
input.classList.add("search-input");
Object.assign(input.style, {
	position: "fixed",
	left: "80px",
	top: "var(--header-height)",
	zIndex: "20",
	margin: "16px",
	height: "48px",
	width: "268px",
	padding: "0 20px",
	font: "inherit",
	fontSize: "15px",
	color: "var(--foreground)",
	background: "var(--raised)",
	border: "1px solid var(--line)",
	outline: "0",
	borderRadius: "9999px",
});
document.body.appendChild(input);

input.addEventListener("input", () => {
	(getMainWorkspace() as WorkspaceSvg).getToolbox()?.refreshSelection();
});

/** Where the search field ends, in screen pixels below the top of the flyout (16 + 48). */
const INPUT_BOTTOM = 64;
/** Room between the search field and the first result. */
const RESULTS_GAP = 16;
/** What sits above the gap in the flyout's own units: its top margin. The (empty) label adds a little more. */
const LABEL_SPACE = 8;

/**
 * The search field floats over the top of the flyout at a fixed size, while the flyout's
 * contents scale with the workspace zoom. So the gap that keeps the first result below the
 * field is worked out for the current zoom.
 */
function resultsOffset(workspace: WorkspaceSvg) {
	const needed = (INPUT_BOTTOM + RESULTS_GAP) / workspace.getScale();
	return Math.max(8, Math.ceil(needed - LABEL_SPACE));
}

const listening = new WeakSet<WorkspaceSvg>();

function isSearchOpen(workspace: WorkspaceSvg) {
	return workspace.getToolbox()?.getSelectedItem()?.getId() === "l_search";
}

function listen(workspace: WorkspaceSvg) {
	if (listening.has(workspace)) return;
	listening.add(workspace);

	let scale = workspace.getScale();
	workspace.addChangeListener((ev) => {
		// 16px of air on both sides of the field
		input.style.width = `${(workspace.getToolbox()?.getFlyout()?.getWidth() || 0) - 32}px`;

		// Zooming changes how far down the results have to start
		if (ev.type === "viewport_change" && workspace.getScale() !== scale) {
			scale = workspace.getScale();
			if (isSearchOpen(workspace)) workspace.getToolbox()?.refreshSelection();
		}
		if (ev.type !== "toolbox_item_select") return;

		if (isSearchOpen(workspace)) {
			input.placeholder = Msg.SEARCH;
			input.focus();
		} else {
			input.value = "";
		}
	});
}

/** What each block says, per workspace (a new one is made when the language changes). */
const searchTexts = new WeakMap<WorkspaceSvg, Map<string, string>>();

/**
 * The text on a block, upper-cased for matching. Reading it means building the block once;
 * that happens with events off, so it doesn't end up in undo, the generated code or the
 * unsaved check, and the result is kept so typing doesn't rebuild every block per key.
 * Nothing of the temporary block may stay behind in the project.
 */
function searchText(workspace: WorkspaceSvg, type: string) {
	let texts = searchTexts.get(workspace);
	if (!texts) {
		texts = new Map();
		searchTexts.set(workspace, texts);
	}

	let text = texts.get(type);
	if (text === undefined) {
		const variables = workspace.getVariableMap();
		const before = new Set(variables.getAllVariables().map((v) => v.getId()));

		Events.disable();
		try {
			const block = new BlockSvg(workspace, type);
			text = serializeBlock(block).toUpperCase();
			block.dispose();
		} catch {
			text = "";
		} finally {
			// Some blocks make a variable for themselves when they are built (a loop
			// counter, a list). Take those out again, or every search leaves variables
			// behind in the project.
			for (const variable of variables.getAllVariables()) {
				if (!before.has(variable.getId())) variables.deleteVariable(variable);
			}
			Events.enable();
		}
		texts.set(type, text);
	}
	return text;
}

export default function (workspace: WorkspaceSvg) {
	let blockList = [
		{
			kind: "label",
			"web-class": "search-input-label",
			text: new Array(64).fill(" ").join(""),
		},
		{
			kind: "sep",
			gap: resultsOffset(workspace),
		},
	];

	if (input.value) {
		const query = input.value.toUpperCase();
		for (const blockDef of getAllBlocks(workspace)) {
			if (searchText(workspace, blockDef.type).includes(query)) {
				blockList.push(blockDef, { kind: "sep", gap: 8 });
			}
		}
	}

	listen(workspace);

	return blockList;
}
