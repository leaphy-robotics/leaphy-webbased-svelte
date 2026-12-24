/**
 * The hello when the chat opens. It is put together on the spot from what is
 * in the workspace, without asking the AI: the help robot only calls the model
 * when the student asks something.
 */
import { get } from "svelte/store";
import { _ } from "svelte-i18n";
import { inFilter } from "$domain/robots";
import robotsGroups from "$domain/robots.groups";
import BlocklyState from "$state/blockly.svelte";
import WorkspaceState from "$state/workspace.svelte";
import { currentCircuit } from "./circuit";

/** Translation keys for the parts the app can recognise in a program. */
const PART_NAMES: Record<string, string> = {
	button: "HELPROBOT_PART_BUTTON",
	gas: "HELPROBOT_PART_GAS",
	"gesture-light": "HELPROBOT_PART_GESTURE",
	led: "HELPROBOT_PART_LED",
	"light-sensor": "HELPROBOT_PART_LIGHT",
	"line-sensor": "HELPROBOT_PART_LINE",
	"rgb-flitz": "HELPROBOT_PART_RGB",
	// Named together: they are only worth mentioning once
	"motor-left": "HELPROBOT_PART_MOTORS",
	"motor-right": "HELPROBOT_PART_MOTORS",
	servo: "HELPROBOT_PART_SERVO",
	tof: "HELPROBOT_PART_TOF",
	temperature: "HELPROBOT_PART_TEMPERATURE",
	ultrasonic: "HELPROBOT_PART_ULTRASONIC",
};

/** On a Flitz the same parts have the names from its blocks. */
const FLITZ_PART_NAMES: Record<string, string> = {
	...PART_NAMES,
	"light-sensor": "HELPROBOT_PART_HAND",
	"line-sensor": "HELPROBOT_PART_BELLY",
	"rgb-flitz": "HELPROBOT_PART_NOSE",
	servo: "HELPROBOT_PART_ARM",
};

/** The parts in the student's circuit, with the connector each one is on. */
function describeParts(): string[] {
	const translate = get(_);
	const circuit = currentCircuit(BlocklyState.workspace);
	const names = inFilter(WorkspaceState.robot, robotsGroups.L_FLITZ_ALL)
		? FLITZ_PART_NAMES
		: PART_NAMES;
	const parts = new Map<string, string>();
	for (const [, id, kind] of circuit.matchAll(/^part (\S+) is (\S+)$/gm))
		if (names[kind]) parts.set(id, translate(names[kind]));

	// Two of the same part (both drive servos) are only worth mentioning once
	const described = new Map<string, string>();
	for (const [id, name] of parts) {
		if (described.has(name)) continue;
		const cable = circuit
			.split("\n")
			.find((line) => line.startsWith("cable ") && line.includes(`${id}:`));
		// The connector is named after its signal pin: D7, A0, …
		const pin = /board:([AD]?\d+)(?= |,|$)/.exec(cable ?? "")?.[1];
		const connector = pin && /^\d+$/.test(pin) ? `D${pin}` : pin;
		described.set(
			name,
			connector
				? translate("HELPROBOT_PART_ON", { values: { part: name, connector } })
				: name,
		);
	}
	return [...described.values()].slice(0, 3);
}

function listWords(items: string[]) {
	const and = get(_)("HELPROBOT_AND");
	if (items.length < 2) return items.join("");
	return `${items.slice(0, -1).join(", ")} ${and} ${items.at(-1)}`;
}

export function greeting(): { text: string; suggestions: string[] } {
	const translate = get(_);
	const robot = WorkspaceState.robot.name;
	const blocks =
		BlocklyState.workspace
			?.getAllBlocks(false)
			.filter(
				(block) =>
					block.type !== "leaphy_start" &&
					!block.isShadow() &&
					!block.isInsertionMarker(),
			).length ?? 0;

	if (!blocks) {
		return {
			text: translate("HELPROBOT_GREETING_EMPTY", { values: { robot } }),
			suggestions: [
				translate("HELPROBOT_START_PROJECT"),
				translate("HELPROBOT_START_WHAT_CAN"),
			],
		};
	}

	const parts = describeParts();
	return {
		text: parts.length
			? translate("HELPROBOT_GREETING_PARTS", {
					values: { robot, parts: listWords(parts) },
				})
			: translate("HELPROBOT_GREETING_BLOCKS", { values: { robot } }),
		suggestions: [
			translate("HELPROBOT_START_STUCK"),
			translate("HELPROBOT_START_EXPLAIN"),
			translate("HELPROBOT_START_ADD"),
		],
	};
}
