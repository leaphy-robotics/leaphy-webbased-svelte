/**
 * Requests a page that embeds the editor (?embed=true) can send to work with
 * blocks and wiring as text, without touching the project that is open:
 *
 * - info: what an agent needs to know to write blocks and wiring for a robot
 * - read: workspace JSON to pseudocode and wiring text
 * - write: pseudocode to workspace JSON that `open` accepts
 * - draw: workspace JSON or wiring text to a picture
 *
 * A request can be for another robot and language than the open project, or
 * come when nothing is open. Blockly keeps the language, the pin menus and the
 * project's lists and signals in global state, so each request swaps those for
 * its own while it runs (synchronously) and puts them back afterwards.
 */
import {
	CIRCUIT_SYNTAX,
	EITHER_NANO,
	NUMBER_FACTS,
	PSEUDOCODE_SYNTAX,
	robotNotes,
} from "@leaphy-robotics/help-server/knowledge";
import {
	arduino,
	CATEGORIES,
	PinSelectorField,
} from "@leaphy-robotics/leaphy-blocks";
import { layoutComponents, type Shields } from "@leaphy-robotics/schemas";
import * as Blockly from "blockly";
import { get } from "svelte/store";
import { _ } from "svelte-i18n";
import { registerCategoryCallbacks, setLocale } from "$domain/blockly/blockly";
import { extensions } from "$domain/blockly/extensions.svelte";
import { readShields } from "$domain/blockly/shields.svelte";
import { light } from "$domain/blockly/theme";
import { circuitForBlocks, parseCircuit } from "$domain/helprobot/circuit";
import {
	allowedTypes,
	type CatalogGroup,
	describeCatalog,
	listAvailableBlocks,
} from "$domain/helprobot/pseudocode/catalog";
import {
	loadBlocks,
	parsePseudocode,
} from "$domain/helprobot/pseudocode/parse";
import { useSchemas } from "$domain/helprobot/pseudocode/schema";
import { serializeWorkspace } from "$domain/helprobot/pseudocode/serialize";
import { inFilter, type RobotDevice, robots } from "$domain/robots";
import robotsGroups from "$domain/robots.groups";
import BlocklyState from "$state/blockly.svelte";

export const SIGNALS = ["info", "read", "write", "draw"];

type Locale = "en" | "nl" | "ua";
const LANGUAGES: Record<Locale, string> = {
	en: "English",
	nl: "Dutch",
	ua: "Ukrainian",
};

/** Longer input than any lesson needs is refused rather than worked on */
const MAX_INPUT = 500_000;

/** Space between separate stacks that write places under each other */
const STACK_GAP = 48;

/** Extensions whose blocks need data trained in the editor itself, which text can't hold */
const TRAINED = ["l_ml", "l_teachable_machine"];

export type SignalResult =
	| { ok: true; [key: string]: string | boolean }
	| { ok: false; errors: string[] };

class SignalError extends Error {}

export function encodeSvg(svgString: string): string {
	const svgWithNamespace = svgString.includes("xmlns")
		? svgString
		: svgString.replace("<svg", '<svg xmlns="http://www.w3.org/2000/svg"');
	const cleanedSvg = svgWithNamespace.trim().replace(/\s+/g, " ");

	return `data:image/svg+xml,${encodeURIComponent(cleanedSvg)}`;
}

/** The lists and mesh signals of a project: menus on blocks pick them by id. */
interface Items {
	lists: { id: string; name: string }[];
	mesh: { id: string; name: string }[];
	/** The shields added to the circuit of a loose Nano */
	shields: Shields;
}

const noItems = (): Items => ({
	lists: [],
	mesh: [],
	shields: readShields(undefined),
});

/**
 * Runs `fn` with Blockly set up for this robot and language and with these
 * lists and signals, and puts everything back the way it was afterwards: the
 * open project keeps its language, pins, lists and signals.
 */
function within<T>(
	robot: RobotDevice,
	locale: Locale,
	items: Items,
	fn: () => T,
): T {
	const messages = { ...Blockly.Msg };
	const pins = [
		PinSelectorField.digitalPinOptions,
		PinSelectorField.analogPinOptions,
		PinSelectorField.pwmPinOptions,
	] as const;
	const lists = CATEGORIES.listManager.lists;
	const signals = CATEGORIES.meshSignals.signals;
	const generator = {
		boardType: arduino.boardType,
		robotType: arduino.robotType,
		builder: arduino.builder,
		shields: arduino.shields,
	};
	const main = Blockly.getMainWorkspace();

	try {
		setLocale(robot, locale);
		PinSelectorField.processPinMappings(robot.mapping);
		CATEGORIES.listManager.lists = {};
		for (const { id, name } of items.lists)
			CATEGORIES.listManager.createItem(name, id);
		CATEGORIES.meshSignals.signals = items.mesh.map((signal) => ({
			...signal,
		}));
		arduino.boardType = robot.board;
		arduino.robotType = robot.id;
		arduino.shields = items.shields;
		// Kept apart from the help robot's schemas, which are for the open project
		useSchemas(`embed/${locale}/${robot.id}`);
		return fn();
	} finally {
		for (const key of Object.keys(Blockly.Msg))
			if (!(key in messages)) delete Blockly.Msg[key];
		Object.assign(Blockly.Msg, messages);
		[
			PinSelectorField.digitalPinOptions,
			PinSelectorField.analogPinOptions,
			PinSelectorField.pwmPinOptions,
		] = pins;
		CATEGORIES.listManager.lists = lists;
		CATEGORIES.meshSignals.signals = signals;
		Object.assign(arduino, generator);
		Blockly.common.setMainWorkspace(main);
	}
}

/** Lists and signals made by name while text is written, so a menu on a block can pick them */
function makeItem(field: string, name: string) {
	if (field === "LIST") {
		const lists = CATEGORIES.listManager;
		const found = lists.getItems().find((list) => list.name === name);
		if (found) return found.id;
		const id = crypto.randomUUID();
		lists.createItem(name, id);
		return id;
	}
	if (field === "SIGNAL") {
		const signals = CATEGORIES.meshSignals;
		const found = signals.getItems().find((signal) => signal.name === name);
		if (found) return found.id;
		const id = crypto.randomUUID();
		signals.createItem(name, id);
		return id;
	}
	return name;
}

/** A workspace that is drawn but never seen, in the light theme of the exports */
function hiddenWorkspace() {
	const container = document.createElement("div");
	container.style.cssText =
		"position: fixed; left: -100000px; top: 0; width: 800px; height: 600px; visibility: hidden; pointer-events: none;";
	document.body.append(container);
	const workspace = Blockly.inject(container, {
		renderer: "zelos",
		media: "blockly-assets",
		theme: light,
		readOnly: true,
	});
	return {
		workspace,
		dispose() {
			workspace.dispose();
			container.remove();
		},
	};
}

/** The boards this robot can hold */
function boardsOf(robot: RobotDevice) {
	return [
		robots[robot.board],
		...(EITHER_NANO.includes(robot.id) ? [robots.l_nano_esp32] : []),
	].filter(Boolean);
}

interface Catalog {
	text: string;
	allowed: Set<string>;
	/** The extension each block needs, for blocks that are not in the toolbox without one */
	extensionOf: Map<string, string>;
}

const catalogs = new Map<string, Catalog>();

/**
 * Every block for this robot with every extension that can run on a board it
 * can hold. The categories that are made by code are read from a workspace
 * that has a variable, a list, a signal and subprograms, so they show all their
 * blocks, like a project would. Runs inside `within`.
 */
function catalogFor(robot: RobotDevice, locale: Locale): Catalog {
	const key = `${robot.id}/${locale}`;
	const cached = catalogs.get(key);
	if (cached) return cached;

	const boards = boardsOf(robot);
	const possible = extensions.filter(
		(extension) =>
			!inFilter(robot, robotsGroups.NOT_EXTENDABLE) &&
			!TRAINED.includes(extension.id) &&
			boards.some((board) => inFilter(board, extension.boards)),
	);

	const hidden = hiddenWorkspace();
	let all: CatalogGroup[];
	let base: CatalogGroup[];
	try {
		const workspace = hidden.workspace;
		registerCategoryCallbacks(workspace);
		Blockly.Events.disable();
		try {
			workspace.getVariableMap().createVariable("x");
			// Every program has a start block, which isn't in the toolbox
			workspace.newBlock("leaphy_start");
			workspace.newBlock("procedures_defnoreturn");
			workspace.newBlock("procedures_defreturn");
		} finally {
			Blockly.Events.enable();
		}
		CATEGORIES.listManager.createItem("list", "list");
		CATEGORIES.meshSignals.createItem("signal");

		all = listAvailableBlocks(
			robot,
			workspace,
			possible.map((extension) => extension.id),
		);
		base = listAvailableBlocks(robot, workspace, []);
	} finally {
		hidden.dispose();
	}

	const translate = get(_);
	const inBase = new Set(base.flatMap((group) => group.types));
	const extensionOf = new Map<string, string>();
	for (const group of all) {
		const extension = possible.find(({ id }) => id === `l_${group.id}`);
		if (!extension) continue;

		const espOnly = !extension.boards.some((board) =>
			inFilter(robots[robot.board], [board]),
		);
		group.note = `extension ${JSON.stringify(translate(extension.name, { locale }))}${espOnly ? ", only on an Arduino Nano ESP32 board" : ""}`;
		for (const type of group.types)
			if (!inBase.has(type)) extensionOf.set(type, extension.id);
	}

	const catalog = {
		text: describeCatalog(all),
		allowed: allowedTypes(all),
		extensionOf,
	};
	catalogs.set(key, catalog);
	return catalog;
}

function guide(robot: RobotDevice, locale: Locale, catalog: string) {
	const notes = robotNotes(robot.id, false);
	const either = EITHER_NANO.includes(robot.id);
	return [
		`# Blocks and wiring for the ${robot.name}`,
		`Programs are written as pseudocode: text that becomes real EasyBloqs blocks. Wiring diagrams are text as well. The words on the blocks are in ${LANGUAGES[locale]}.`,
		`## Pseudocode\n${PSEUDOCODE_SYNTAX}
- ___ is a gap: an empty spot, drawn as a grey "?" block, for a plugged-in value or a line of blocks that is left to fill in. A menu setting can't be a gap.
- Variables, lists and mesh signals are written by name, never by an id: $speed reads the variable speed, LIST="scores" picks the list scores. Writing the blocks makes them in the project.
- A program runs from leaphy_start. Stacks that don't hang under it never run, apart from subprograms and blocks that start a stack of their own.
- Only use block types from the list of available blocks below, written exactly as listed.`,
		`## Wiring\nA wiring diagram has one statement per line:\n${CIRCUIT_SYNTAX}`,
		...(notes ? [`## About this robot\n${notes}`] : []),
		`## Board\n${
			either
				? `The ${robot.name} can hold an Arduino Nano or an Arduino Nano ESP32; the name is printed on the board. Extensions marked "only on an Arduino Nano ESP32 board" need the second one.`
				: `The ${robot.name} has an ${robots[robot.board]?.name ?? robot.board} board.`
		}`,
		`## How things behave\n${NUMBER_FACTS}`,
		`## Available blocks
One line per block: how to write it, what it gives back, in quotes the words on the block, and sometimes a note after //. Blocks under a heading that names an extension need that extension: writing them switches it on in the project.
Some categories have a button (a line starting with Button) that makes a variable, list or signal first: in the editor their blocks only show up once it has been pressed and given a name. Written blocks get what they need without it, but when students build the blocks themselves, a lesson has to tell them to press it, with its exact words and the category's name.

${catalog}`,
	].join("\n\n");
}

/** Workspace JSON, read as untrusted data */
function parseContent(content: unknown) {
	if (typeof content !== "string" || content.length > MAX_INPUT)
		throw new SignalError("content must be workspace JSON as a string");
	let json: unknown;
	try {
		json = JSON.parse(content);
	} catch {
		throw new SignalError("content is not valid JSON");
	}
	if (!json || typeof json !== "object" || Array.isArray(json))
		throw new SignalError("content is not a workspace");
	const workspace = json as Record<string, unknown>;

	const named = (value: unknown, what: string) => {
		if (value === undefined || value === null) return [];
		if (
			!Array.isArray(value) ||
			!value.every(
				(item) =>
					item &&
					typeof item === "object" &&
					typeof item.id === "string" &&
					typeof item.name === "string",
			)
		)
			throw new SignalError(`content has invalid ${what}`);
		return (value as { id: string; name: string; type?: unknown }[]).map(
			({ id, name, type }) => ({
				id,
				name,
				type: typeof type === "string" ? type : "",
			}),
		);
	};
	const blocks = (workspace.blocks as { blocks?: unknown } | undefined)?.blocks;
	if (blocks !== undefined && !Array.isArray(blocks))
		throw new SignalError("content has invalid blocks");

	return {
		variables: named(workspace.variables, "variables"),
		items: {
			lists: named(workspace.lists, "lists"),
			mesh: named(workspace.mesh, "mesh signals"),
			shields: readShields(workspace.shields),
		} satisfies Items,
		blocks: (blocks ?? []) as Blockly.serialization.blocks.State[],
	};
}

function loadContent(
	content: ReturnType<typeof parseContent>,
	workspace: Blockly.Workspace,
) {
	Blockly.Events.disable();
	try {
		const variables = workspace.getVariableMap();
		for (const { name, id, type } of content.variables)
			variables.createVariable(name, type, id);
		for (const block of content.blocks)
			Blockly.serialization.blocks.append(block, workspace);
	} catch (error) {
		throw new SignalError(
			`content can't be loaded: ${error instanceof Error ? error.message : error}`,
		);
	} finally {
		Blockly.Events.enable();
	}
}

function info(robot: RobotDevice, locale: Locale) {
	const catalog = within(robot, locale, noItems(), () =>
		catalogFor(robot, locale),
	);
	return { guide: guide(robot, locale, catalog.text) };
}

function read(
	robot: RobotDevice,
	locale: Locale,
	data: Record<string, unknown>,
) {
	const content = parseContent(data.content);
	return within(robot, locale, content.items, () => {
		const workspace = new Blockly.Workspace();
		try {
			loadContent(content, workspace);
			return {
				text: serializeWorkspace(workspace),
				circuit: circuitForBlocks(workspace, () => {}),
			};
		} finally {
			workspace.dispose();
		}
	});
}

async function write(
	robot: RobotDevice,
	locale: Locale,
	data: Record<string, unknown>,
) {
	const text = data.text;
	if (typeof text !== "string" || text.length > MAX_INPUT)
		throw new SignalError("text must be pseudocode as a string");

	const items = noItems();
	const hidden = within(robot, locale, items, () => {
		const catalog = catalogFor(robot, locale);
		const parsed = parsePseudocode(text, {
			allowed: catalog.allowed,
			item: makeItem,
		});
		if (parsed.ok === false) throw new SignalError(parsed.errors.join("\n"));

		const enabled = new Set(
			parsed.types.flatMap((type) => catalog.extensionOf.get(type) ?? []),
		);
		// The lists and signals the text named, made while it was read
		items.lists = CATEGORIES.listManager
			.getItems()
			.map(({ id, name }) => ({ id, name }));
		items.mesh = CATEGORIES.meshSignals.getItems().map((signal) => ({
			...signal,
		}));

		const drawn = hiddenWorkspace();
		Blockly.Events.disable();
		try {
			loadBlocks(parsed.state, drawn.workspace);
		} catch (error) {
			drawn.dispose();
			throw error;
		} finally {
			Blockly.Events.enable();
		}
		return { drawn, parsed, enabled };
	});

	try {
		// Stacks go under each other, measured as they are drawn
		await Blockly.renderManagement.finishQueuedRenders();
		let y = 0;
		const blocks = hidden.drawn.workspace.getTopBlocks(false).map((block) => {
			const state = Blockly.serialization.blocks.save(block, {
				addCoordinates: false,
			});
			state.x = 0;
			state.y = y;
			// Like in a new project, the start block can't be deleted
			if (block.type === "leaphy_start") state.deletable = false;
			y += block.getHeightWidth().height + STACK_GAP;
			return state;
		});

		const content: Record<string, unknown> = {
			blocks: { languageVersion: 0, blocks },
			// Subprograms make variables for their parameters too
			variables: hidden.drawn.workspace
				.getVariableMap()
				.getAllVariables()
				.map((variable) => ({
					name: variable.getName(),
					id: variable.getId(),
					...(variable.getType() ? { type: variable.getType() } : {}),
				})),
		};
		if (hidden.enabled.size)
			content.extensions = { enabled: [...hidden.enabled] };
		if (items.lists.length) content.lists = items.lists;
		if (items.mesh.length) content.mesh = items.mesh;
		return { content: JSON.stringify(content) };
	} finally {
		hidden.drawn.dispose();
	}
}

async function draw(
	robot: RobotDevice,
	locale: Locale,
	data: Record<string, unknown>,
) {
	if (typeof data.circuit === "string") {
		if (data.circuit.length > MAX_INPUT)
			throw new SignalError("circuit is too long");
		let builder: ReturnType<typeof parseCircuit>;
		try {
			const circuit = data.circuit;
			builder = within(robot, locale, noItems(), () => parseCircuit(circuit));
		} catch (error) {
			throw new SignalError(
				error instanceof Error ? error.message : String(error),
			);
		}
		// The same drawing as the circuit export
		const canvas = document.createElement("canvas");
		await layoutComponents(canvas, builder);
		return { image: canvas.toDataURL() };
	}

	const content = parseContent(data.content);
	const hidden = within(robot, locale, content.items, () => {
		const drawn = hiddenWorkspace();
		try {
			loadContent(content, drawn.workspace);
		} catch (error) {
			drawn.dispose();
			throw error;
		}
		return drawn;
	});
	try {
		await Blockly.renderManagement.finishQueuedRenders();
		const svg = BlocklyState.getSvg(hidden.workspace);
		if (!svg) throw new SignalError("there are no blocks to draw");
		return { image: encodeSvg(svg) };
	} finally {
		hidden.dispose();
	}
}

/** Answers one request. Never throws: what went wrong is in the answer. */
export async function handleSignal(
	data: Record<string, unknown>,
): Promise<SignalResult> {
	try {
		const robot =
			typeof data.robot === "string" && Object.hasOwn(robots, data.robot)
				? robots[data.robot]
				: undefined;
		if (!robot)
			throw new SignalError(`unknown robot ${JSON.stringify(data.robot)}`);
		const locale = data.locale as Locale;
		if (!Object.hasOwn(LANGUAGES, locale))
			throw new SignalError(`unknown locale ${JSON.stringify(data.locale)}`);

		switch (data.type) {
			case "info":
				return { ok: true, ...info(robot, locale) };
			case "read":
				return { ok: true, ...read(robot, locale, data) };
			case "write":
				return { ok: true, ...(await write(robot, locale, data)) };
			case "draw":
				return { ok: true, ...(await draw(robot, locale, data)) };
		}
		throw new SignalError(`unknown request ${JSON.stringify(data.type)}`);
	} catch (error) {
		if (error instanceof SignalError)
			return { ok: false, errors: error.message.split("\n") };
		console.error(error);
		return {
			ok: false,
			errors: [error instanceof Error ? error.message : String(error)],
		};
	}
}
