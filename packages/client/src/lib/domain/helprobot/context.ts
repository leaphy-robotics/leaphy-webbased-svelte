/**
 * Describes what the student has on screen, for the help robot. This is what
 * lets it start from their robot, their blocks and their wiring instead of
 * asking them to explain it all.
 */
import type {
	AppLabels,
	ExtensionInfo,
	HelpContext,
	Locale,
	Plan,
} from "@leaphy-robotics/help-server/protocol";
import * as Blockly from "blockly";
import { get } from "svelte/store";
import { _, locale } from "svelte-i18n";
import Extensions, { extensions } from "$domain/blockly/extensions.svelte";
import { inFilter, type RobotDevice, robots } from "$domain/robots";
import { RobotType } from "$domain/robots.types";
import BlocklyState from "$state/blockly.svelte";
import LastUpload from "$state/lastUpload.svelte";
import SerialState from "$state/serial.svelte";
import WorkspaceState, { Mode } from "$state/workspace.svelte";
import { listAnimations } from "./animations";
import { currentCircuit } from "./circuit";
import {
	allowedTypes,
	describeCatalog,
	listAvailableBlocks,
} from "./pseudocode/catalog";
import { resetSchemas } from "./pseudocode/schema";
import { describeProgram, serializeWorkspace } from "./pseudocode/serialize";

/** The robots the help robot knows well enough to teach with. */
const SUPPORTED = [RobotType.L_STARLING, RobotType.L_NANO];

export function isSupported(robot: RobotDevice | undefined) {
	return (
		!!robot && WorkspaceState.Mode === Mode.BLOCKS && inFilter(robot, SUPPORTED)
	);
}

export function currentLocale(): Locale {
	const current = get(locale);
	return current === "nl" || current === "ua" ? current : "en";
}

let schemaKey = "";
/** The words on blocks depend on the language, the pins on the robot. */
function refreshSchemas() {
	const key = `${currentLocale()}/${WorkspaceState.robot?.id}`;
	if (key !== schemaKey) resetSchemas();
	schemaKey = key;
}

/** The blocks the student can use right now. */
export function availableBlocks() {
	refreshSchemas();
	return listAvailableBlocks(WorkspaceState.robot, BlocklyState.workspace);
}

function describeExtensions(): ExtensionInfo[] {
	const translate = get(_);
	// The same board the editor's own extension list goes by
	const board = SerialState.board || robots.l_nano;
	return extensions.map((extension) => {
		const supported = inFilter(board, extension.boards);
		const onlyEsp =
			extension.boards.length === 1 &&
			extension.boards[0] === RobotType.L_NANO_ESP32;
		return {
			id: extension.id,
			name: translate(extension.name),
			description: translate(extension.description),
			state: Extensions.enabled.includes(extension.id)
				? "enabled"
				: supported
					? "available"
					: "needs_board",
			...(supported || !onlyEsp
				? {}
				: { needsBoard: robots.l_nano_esp32.name }),
		};
	});
}

/** The words on the app's buttons, so the help robot can name the one a student needs */
function labels(): AppLabels {
	const translate = get(_);
	return {
		upload: translate("UPLOAD"),
		connect: translate("CONNECT_ROBOT"),
		save: translate("SAVE"),
		saveAs: translate("SAVEAS"),
		projects: translate("PROJECT"),
		open: translate("OPEN"),
		undo: translate("UNDO"),
		output: translate("SERIAL_OUTPUT"),
		tips: translate("HELP"),
		drivers: translate("DRIVER_INSTALL_TITLE"),
		examples: translate("EXAMPLES"),
		addExtension: translate("ADD_EXTENSION"),
		bluetoothConnect: Blockly.Msg.LEAPHY_BLE_CONNECT,
		bluetoothOpen: Blockly.Msg.LEAPHY_BLE_CONNECTED,
	};
}

function warnings(workspace: Blockly.Workspace) {
	const texts = new Set<string>();
	for (const block of workspace.getAllBlocks(false)) {
		const icon = block.getIcon(Blockly.icons.IconType.WARNING);
		const text = icon?.getText();
		if (text) texts.add(`${block.type}: ${text.replace(/\s+/g, " ")}`);
	}
	return [...texts].slice(0, 20);
}

/** Which lines were added and removed, in order. Enough to see what the student touched. */
export function diffLines(before: string, after: string): string {
	const a = before.split("\n");
	const b = after.split("\n");
	// Longest common subsequence, from the end so the walk below reads forward
	const table = Array.from({ length: a.length + 1 }, () =>
		new Array<number>(b.length + 1).fill(0),
	);
	for (let i = a.length - 1; i >= 0; i--)
		for (let j = b.length - 1; j >= 0; j--)
			table[i][j] =
				a[i] === b[j]
					? table[i + 1][j + 1] + 1
					: Math.max(table[i + 1][j], table[i][j + 1]);

	const lines: string[] = [];
	let i = 0;
	let j = 0;
	while (i < a.length || j < b.length) {
		if (i < a.length && j < b.length && a[i] === b[j]) {
			i++;
			j++;
		} else if (
			j < b.length &&
			(i === a.length || table[i][j + 1] >= table[i + 1][j])
		) {
			lines.push(`+ ${b[j++].trim()}`);
		} else {
			lines.push(`- ${a[i++].trim()}`);
		}
	}
	return lines.slice(0, 60).join("\n");
}

export interface ContextOptions {
	plan?: Plan;
	/** The program as the help robot last saw it */
	previousProgram?: string;
	/** A block the student is asking about */
	focus?: Blockly.Block;
}

export function buildContext(options: ContextOptions = {}): HelpContext {
	const workspace = BlocklyState.workspace;
	const robot = WorkspaceState.robot;
	const groups = availableBlocks();

	const program = workspace
		? describeProgram(
				workspace,
				options.focus?.workspace === workspace
					? { block: options.focus, note: "The student is asking about" }
					: undefined,
			)
		: "";
	// Without the notes, so pointing at a block doesn't count as a change
	const plain = workspace ? serializeWorkspace(workspace) : "";

	return {
		locale: currentLocale(),
		robot: { id: robot.id, name: robot.name },
		...(SerialState.board ? { board: SerialState.board.name } : {}),
		connected: !!SerialState.port,
		program,
		...(options.previousProgram !== undefined &&
		options.previousProgram !== plain
			? { programChanges: diffLines(options.previousProgram, plain) }
			: {}),
		variables:
			workspace
				?.getVariableMap()
				.getAllVariables()
				.map((variable) => variable.getName()) ?? [],
		wiring: currentCircuit(workspace),
		warnings: workspace ? warnings(workspace) : [],
		catalog: describeCatalog(groups),
		extensions: describeExtensions(),
		animations: listAnimations(allowedTypes(groups)),
		labels: labels(),
		...(LastUpload.last
			? {
					upload: {
						ok: LastUpload.last.ok,
						current: LastUpload.current,
						failedAt: LastUpload.last.failedAt,
						log: LastUpload.last.log,
					},
				}
			: {}),
		...(options.plan ? { plan: options.plan } : {}),
	};
}

/** The program without notes: what "did it change" is compared on. */
export function plainProgram() {
	return BlocklyState.workspace
		? serializeWorkspace(BlocklyState.workspace)
		: "";
}
