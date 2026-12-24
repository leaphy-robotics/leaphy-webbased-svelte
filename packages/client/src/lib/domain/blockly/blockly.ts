import type { utils, Workspace } from "blockly";
import * as Blockly from "blockly";
import { ContextMenuRegistry, serialization, type WorkspaceSvg } from "blockly";
import "@blockly/field-bitmap";
import { BackpackChange } from "@blockly/workspace-backpack";
import {
	blocks,
	CATEGORIES,
	PinSelectorField,
	registerExtensions,
	translations,
} from "@leaphy-robotics/leaphy-blocks";
import defaultProgram from "$assets/default-program.json?raw";
import ErrorPopup from "$components/core/popups/popups/Error.svelte";
import Prompt from "$components/core/popups/popups/Prompt.svelte";
import TeachableMachine from "$components/core/popups/popups/teachable-machine/TeachableMachine.svelte";
import Warning from "$components/core/popups/popups/Warning.svelte";
import DebuggingSerializer from "$domain/blockly/debugging.svelte";
import { explainSensorOption } from "$domain/blockly/explainers";
import { helpRobotExplainOption } from "$domain/blockly/helpRobotMenu";
import Shields from "$domain/blockly/shields.svelte";
import { defineGapBlocks } from "$domain/helprobot/pseudocode/schema";
import { inFilter, type RobotDevice } from "$domain/robots";
import { RobotType } from "$domain/robots.types";
import BlocklyState from "$state/blockly.svelte";
import PopupState from "$state/popup.svelte";
import SerialState from "$state/serial.svelte";
import { Backpack } from "./backpack";
import { LeaphyCategory } from "./category-ui/category";
import toolbox from "./toolbox";
import "@blockly/toolbox-search";
import type { BlockDefinition } from "blockly/core/blocks";
import type {
	FlyoutDefinition,
	FlyoutItemInfoArray,
} from "blockly/core/utils/toolbox";
import { get } from "svelte/store";
import { _ as translate } from "svelte-i18n";
import bluetooth from "$domain/blockly/bluetooth";
import search from "$domain/blockly/category-ui/search";
import LeaphyToolbox from "$domain/blockly/category-ui/toolbox.svelte";
import TeachableMachineState from "$state/teachableMachine.svelte";
import WorkspaceState from "$state/workspace.svelte";
import Extensions from "./extensions.svelte";
import { registerColorPickers } from "./fields/colorPicker";
import { addDroppedSubprograms } from "./ledstrip";
import { resolveMessages } from "./messages";
import { warnMissingBlocks } from "./requiredBlocks";
import { blockFont } from "./theme";

Blockly.defineBlocksWithJsonArray(blocks);
registerColorPickers();
Blockly.fieldRegistry.register("field_pin_selector", PinSelectorField);
Blockly.registry.register(
	Blockly.registry.Type.TOOLBOX_ITEM,
	Blockly.ToolboxCategory.registrationName,
	LeaphyCategory,
	true,
);
Blockly.registry.register(
	Blockly.registry.Type.SERIALIZER,
	"extensions",
	Extensions,
);
Blockly.registry.register(
	Blockly.registry.Type.SERIALIZER,
	"lists",
	new CATEGORIES.ListSerializer(),
);
Blockly.registry.register(
	Blockly.registry.Type.SERIALIZER,
	"mesh",
	new CATEGORIES.MeshSignalSerializer(),
);
Blockly.registry.register(
	Blockly.registry.Type.SERIALIZER,
	"ml",
	new CATEGORIES.MLSerializer(),
);
Blockly.registry.register(
	Blockly.registry.Type.SERIALIZER,
	"debugging",
	DebuggingSerializer,
);
Blockly.registry.register(Blockly.registry.Type.SERIALIZER, "shields", Shields);
Blockly.registry.register(
	Blockly.registry.Type.SERIALIZER,
	"teachableMachine",
	TeachableMachineState,
);

registerExtensions(Blockly);
defineGapBlocks();

Blockly.Extensions.register(
	"teachable_class_select_extension",
	function (this: Blockly.Block) {
		const input = this.getInput("CLASS");
		if (!input) return;

		input.appendField(
			new Blockly.FieldDropdown(() => {
				const options = TeachableMachineState.classes.map(
					(item, index) =>
						[
							item.name ||
								get(translate)("TEACHABLE_MACHINE_DEFAULT_CLASS", {
									values: { number: index + 1 },
								}),
							String(index),
						] as [string, string],
				);
				return options.length
					? options
					: [[get(translate)("TEACHABLE_MACHINE_NO_CLASSES"), "0"]];
			}),
			"CLASS",
		);
	},
);

Blockly.dialog.setConfirm(async (title, callback) => {
	const confirmed = await PopupState.open({
		component: Warning,
		data: {
			title,
			showCancel: true,
		},
		allowInteraction: false,
	});
	callback(confirmed as boolean);
});

Blockly.dialog.setPrompt(async (title, defaultValue, callback) => {
	const name = await PopupState.open({
		component: Prompt,
		data: {
			name: title,
			placeholder: title,
			value: defaultValue,
			confirm: "OK_VARIABLE",
		},
		allowInteraction: false,
	});
	if (name) callback(name as string);
});

const play = Blockly.WorkspaceAudio.prototype.play;
Blockly.WorkspaceAudio.prototype.play = function (name, opt_volume) {
	if (!BlocklyState.audio) return;

	play.call(this, name, opt_volume);
};

export function loadToolbox(robot: RobotDevice): utils.toolbox.ToolboxInfo {
	const contents = toolbox
		.filter(({ robots }) => (robots ? inFilter(robot, robots) : true))
		.map((category) => {
			const result: Record<string, any> = {
				kind: "category",
				toolboxitemid: category.id.replace("%robot%", robot.id),
				name: category.name,
				categorystyle: category.style,
			};

			if (category.custom) result.custom = category.custom;
			if (!category.groups) return result as utils.toolbox.CategoryInfo;

			result.custom = category.id;
			return result as utils.toolbox.CategoryInfo;
		});

	return {
		kind: "categoryToolbox",
		contents,
	};
}

function registerDynamicCategories(
	robot: RobotDevice,
	workspace: WorkspaceSvg,
) {
	for (const category of toolbox) {
		if (!category.groups) continue;

		const expanded = new Set<number>();
		for (let i = 0; i < category.groups.length; i++) {
			const group = category.groups[i];

			if (!("defaultExpanded" in group)) {
				expanded.add(i);
				continue;
			}
			if (group.defaultExpanded) {
				expanded.add(i);
			}
		}

		workspace.registerToolboxCategoryCallback(category.id, () => {
			return category.groups.flatMap((group, i) => {
				const contents = [];

				if ("label" in group) {
					contents.push({
						kind: "label",
						text: (expanded.has(i) ? "▼ " : "► ") + get(translate)(group.label),
						"web-class": `category-${category.id}-group-${i}`,
					});
					if (expanded.has(i)) {
						contents.push({ kind: "sep", gap: "8" });
					}
				}
				if (expanded.has(i)) {
					contents.push(
						...group.blocks
							.filter(({ robots }) => (robots ? inFilter(robot, robots) : true))
							.flatMap((item) => {
								return [
									{ kind: "sep", gap: "8" },
									{ kind: "block", ...resolveMessages(item) },
								];
							})
							.slice(1),
					);
				}

				return contents;
			});
		});

		let removeController: AbortController;
		function registerListeners() {
			removeController?.abort();
			removeController = new AbortController();

			category.groups.forEach((group, i) => {
				if (!("label" in group)) return;

				const label = document.querySelector(
					`.category-${category.id}-group-${i}`,
				);
				if (!label) return;

				label.addEventListener(
					"click",
					() => {
						if (expanded.has(i)) {
							expanded.delete(i);
						} else {
							expanded.add(i);
						}
						workspace.refreshToolboxSelection();
						registerListeners();
					},
					{ signal: removeController.signal },
				);
			});
		}

		workspace.addChangeListener((event: Blockly.Events.Abstract) => {
			if (event.type !== "toolbox_item_select") return;
			registerListeners();
		});
	}
}

export function isCompatible(workspace: WorkspaceSvg, robot: RobotDevice) {
	let incompatible = new Set<string>();
	let compatible = new Set<string>();
	for (const category of toolbox) {
		if (category.robots && !inFilter(robot, category.robots)) {
			if (category.id === "l_lists") {
				for (const block of blocks) {
					if (block.style === "list_blocks") incompatible.add(block.type);
				}
			} else {
				for (const block of category.groups.flat()) {
					incompatible.add(block.type);
				}
			}
		} else if (!category.custom) {
			for (const block of category.groups.flat()) {
				if ("robots" in block && !inFilter(robot, block.robots))
					incompatible.add(block.type);
				else compatible.add(block.type);
			}
		}
	}

	for (const block of compatible) {
		incompatible.delete(block);
	}
	return !Array.from(incompatible.values()).find((block) => {
		if (block === "text") return false;

		return !!workspace.getBlocksByType(block).length;
	});
}

export function setLocale(robot: RobotDevice, locale: string) {
	const translation = translations[locale];
	Blockly.setLocale(translation);
	if (robot.type === RobotType.L_FLITZ_NANO) {
		translation.ARD_SERVO_WRITE = translation.ARD_SERVO_ARM_WRITE;
	} else {
		translation.ARD_SERVO_WRITE = translation.ARD_SERVO_REGULAR_WRITE;
	}
}

// Load a workspace from a JSON or XML string
/**
 * Replaces the workspace's contents. The undo history is cleared because it refers
 * to blocks that no longer exist.
 */
export function replaceWorkspace(
	content: Record<string, any>,
	workspace: Workspace,
) {
	serialization.workspaces.load(content, workspace);
	workspace.clearUndo();
}

export function loadWorkspaceFromString(content: string, workspace: Workspace) {
	try {
		const json = JSON.parse(content);
		replaceWorkspace(json, workspace);
	} catch {
		try {
			// It's not JSON, maybe it's XML
			const xml = Blockly.utils.xml.textToDom(content);
			workspace.clear();
			Blockly.Xml.domToWorkspace(xml, workspace);
			workspace.clearUndo();
		} catch {
			PopupState.open({
				component: ErrorPopup,
				data: {
					title: "INVALID_WORKSPACE",
					message: "INVALID_WORKSPACE_MESSAGE",
				},
				allowInteraction: false,
			});
			return false;
		}
	}

	return true;
}

function pythonProcedureCategory(workspace: WorkspaceSvg) {
	const blocklyCallback = workspace.getToolboxCategoryCallback("PROCEDURE");
	if (!blocklyCallback) throw new Error("Procedure category not found");

	let blockList: FlyoutDefinition = [
		{
			kind: "block",
			type: "raw_code_line",
		},
		...(blocklyCallback(workspace) as FlyoutItemInfoArray),
	];

	return blockList;
}

// Blockly preloads its sounds without handling failures. A failed download only means
// that the sound doesn't play, so it shouldn't become an unhandled rejection.
const loadSound = Blockly.WorkspaceAudio.prototype.load;
Blockly.WorkspaceAudio.prototype.load = async function (filenames, name) {
	try {
		await loadSound.call(this, filenames, name);
	} catch (e) {
		console.warn(`Unable to load sound ${name}`, e);
	}
};

/** Below this width the flyout no longer fits next to the workspace. */
const narrowLayout = window.matchMedia("(max-width: 999px)");

/** Whether the flyout lies over the workspace and closes by itself (narrow windows). */
export function isFlyoutOverlay() {
	return narrowLayout.matches;
}

/** An abort signal that fires when the workspace is disposed, to clean up listeners. */
function untilDisposed(workspace: WorkspaceSvg) {
	const controller = new AbortController();
	const dispose = workspace.dispose.bind(workspace);
	workspace.dispose = () => {
		controller.abort();
		dispose();
	};
	return controller.signal;
}

/**
 * On wide windows the flyout stays open next to the workspace. On narrow ones (a small
 * Chromebook, a window on half the screen) it would leave too little room to build in, so
 * there it lies over the workspace and closes after a block is dragged out or the
 * workspace is clicked. Clicking a category opens it again.
 */
export function syncFlyoutMode(workspace: WorkspaceSvg) {
	const toolbox = workspace.getToolbox() as Blockly.Toolbox | null;
	const flyout = toolbox?.getFlyout() as Blockly.Flyout | null;
	if (!toolbox || !flyout) return;

	const overlay = isFlyoutOverlay();
	if (flyout.autoClose !== overlay) flyout.setAutoClose(overlay);

	if (overlay) {
		toolbox.clearSelection();
	} else if (!toolbox.getSelectedItem()) {
		// Back to the wide layout: reopen what was open, or the first category after search
		const previous = toolbox.getPreviouslySelectedItem();
		if (previous && previous.getId() !== "l_search") {
			toolbox.setSelectedItem(previous);
		} else {
			toolbox.selectItemByPosition(1);
		}
	}
	workspace.resize();
}

/**
 * Blockly sizes blocks by measuring their text. The app loads Lexend long before a
 * workspace exists, but if it isn't there yet (a slow connection, opening straight into a
 * project) the blocks were measured with a fallback font: measure and draw them again once
 * the real one arrives. If it never loads, the fallback stays and still fits.
 */
function rerenderWhenFontLoads(workspace: WorkspaceSvg, disposed: AbortSignal) {
	if (!document.fonts || document.fonts.check(blockFont)) return;

	document.fonts
		.load(blockFont)
		.then((faces) => {
			if (!faces.length || disposed.aborted) return;

			for (const block of workspace.getAllBlocks(false)) block.markDirty();
			workspace.refreshTheme();
			workspace.render();
		})
		.catch(() => {});
}

/** The blocks that appear once a sound model has been trained with the button */
export const TEACHABLE_BLOCKS = [
	{ kind: "block", type: "teachable_audio_classify" },
	{ kind: "block", type: "teachable_audio_detected" },
	{ kind: "block", type: "teachable_audio_confidence" },
];

/** The toolbox categories whose contents are made by code: what is in them depends on the project. */
export function registerCategoryCallbacks(workspace: WorkspaceSvg) {
	workspace.registerToolboxCategoryCallback("LISTS", CATEGORIES.LISTS);
	workspace.registerToolboxCategoryCallback("MESH", CATEGORIES.MESH);
	workspace.registerToolboxCategoryCallback("ML", CATEGORIES.ML);
	workspace.registerToolboxCategoryCallback("TEACHABLE_MACHINE", () => [
		{
			kind: "button",
			text: "%{BKY_TEACHABLE_AUDIO_OPEN}",
			callbackkey: "teachable_machine_open",
		},
		...(TeachableMachineState.model ? TEACHABLE_BLOCKS : []),
	]);
	workspace.registerToolboxCategoryCallback("BLE", bluetooth);
	workspace.registerToolboxCategoryCallback(
		"PYTHON_PROCEDURE",
		pythonProcedureCategory,
	);
}

export function setupWorkspace(
	robot: RobotDevice,
	element: HTMLDivElement,
	theme: Blockly.Theme,
	content?: { [key: string]: any },
) {
	PinSelectorField.processPinMappings(robot.mapping);

	const workspace = Blockly.inject(element, {
		renderer: "zelos",
		media: "blockly-assets",
		toolbox: loadToolbox(robot),
		theme: theme,
		zoom: {
			controls: true,
			startScale: 0.8,
		},
		plugins: {
			toolbox: LeaphyToolbox,
		},
	});
	Blockly.serialization.workspaces.load(
		content || JSON.parse(defaultProgram),
		workspace,
	);

	const toolbox = workspace.getToolbox();
	registerDynamicCategories(robot, workspace);
	addDroppedSubprograms(workspace);
	warnMissingBlocks(workspace);
	registerCategoryCallbacks(workspace);
	workspace.registerButtonCallback("teachable_machine_open", async () => {
		try {
			await SerialState.withPort(async () => {
				await PopupState.open({
					component: TeachableMachine,
					data: {},
					allowInteraction: true,
				});
			});
		} finally {
			workspace.refreshToolboxSelection();
		}
	});
	workspace.registerToolboxCategoryCallback("SEARCH", search);
	// Focus leaving the flyout doesn't close it: that also happens on a click on a category
	// or in the search field. In the narrow layout it closes after a block is dragged out
	// and on a click on the workspace, which Blockly does by itself.
	toolbox.getFlyout().getWorkspace().onTreeBlur = () => {};
	toolbox.getFlyout().autoClose = false;
	toolbox.selectItemByPosition(0);
	toolbox.refreshTheme();
	const disposed = untilDisposed(workspace);
	syncFlyoutMode(workspace);
	narrowLayout.addEventListener("change", () => syncFlyoutMode(workspace), {
		signal: disposed,
	});
	rerenderWhenFontLoads(workspace, disposed);

	const backpack = new Backpack(workspace);
	Blockly.registry.unregister(Blockly.registry.Type.SERIALIZER, "backpack");

	backpack.setContents(JSON.parse(localStorage.getItem("backpack")) || []);
	workspace.addChangeListener((event: Blockly.Events.Abstract) => {
		if (!(event instanceof BackpackChange)) return;

		localStorage.setItem("backpack", JSON.stringify(backpack.getContents()));
	});
	workspace.addChangeListener(Blockly.Events.disableOrphans);

	backpack.init();

	return workspace;
}

ContextMenuRegistry.registry.register(helpRobotExplainOption);
ContextMenuRegistry.registry.register(explainSensorOption);

export { getAllBlocks } from "$domain/blockly/category-ui/search";
