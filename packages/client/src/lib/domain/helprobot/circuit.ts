/**
 * Wiring as text, in both directions. The app works out how parts connect to
 * the board from the blocks (each block's code generator adds its part and its
 * cable). This file writes that result out for the help robot to read, and
 * turns the same text back into a diagram, using the part drawings and
 * connector names the app already has.
 *
 *   part ultrasonic-7-8 is ultrasonic
 *   cable ultrasonic-7-8:Trig <-> board:D7, ultrasonic-7-8:Echo <-> board:D8, …
 *
 * `board` is the robot's main board, `i2c-addon` the I2C add-on and `motor-board`
 * the board for DC motors that plug into it. Which ones there are depends on the
 * robot the generator is set to, and on a loose Nano on what is plugged into them.
 * A cable line is one connector: its wires in the order they sit in the plug.
 */
import { arduino } from "@leaphy-robotics/leaphy-blocks";
import type { Component, ComponentBuilder } from "@leaphy-robotics/schemas";
import * as schemas from "@leaphy-robotics/schemas";
import type * as Blockly from "blockly";

const BOARD = "board";
const ADDON = "i2c-addon";
const MOTORS = "motor-board";

/** The parts the app can draw, by the name the help robot uses for them. */
const PARTS: Record<string, Component> = {
	button: schemas.Button,
	gas: schemas.Gas,
	"gesture-light": schemas.GestureLight,
	led: schemas.Led,
	"light-sensor": schemas.LightSensor,
	"line-sensor": schemas.LineSensor,
	"rgb-flitz": schemas.RGBFlitz,
	"motor-left": schemas.MotorLeft,
	"motor-right": schemas.MotorRight,
	servo: schemas.servo,
	tof: schemas.ToF,
	temperature: schemas.Temperature,
	ultrasonic: schemas.Ultrasonic,
};

const partName = (component: Component) =>
	Object.entries(PARTS).find(([, part]) => part === component)?.[0];

/** The boards have fixed ids in a builder; everything else keeps its own. */
function publicId(builder: ComponentBuilder, id: string) {
	if (id === builder.board.id) return BOARD;
	if (id === builder.i2c?.id) return ADDON;
	if (id === builder.motors?.id) return MOTORS;
	return id.replace(/[\s:,]/g, "_");
}

export function serializeCircuit(
	builder: ComponentBuilder | undefined,
): string {
	if (!builder) return "";

	const lines: string[] = [];
	for (const joined of builder.components) {
		for (const { id, component } of joined.components) {
			const name = partName(component);
			if (name) lines.push(`part ${publicId(builder, id)} is ${name}`);
		}
	}

	const cables = new Map<string, string[]>();
	for (const wire of builder.wires) {
		const ends = `${publicId(builder, wire.componentA)}:${wire.portA} <-> ${publicId(builder, wire.componentB)}:${wire.portB}`;
		cables.set(wire.cable, [...(cables.get(wire.cable) ?? []), ends]);
	}
	for (const wires of cables.values()) lines.push(`cable ${wires.join(", ")}`);

	return lines.join("\n");
}

/** Whether there is anything to plug in: a board on its own has no wiring to show. */
export function hasWiring(circuit: string) {
	return /^cable /m.test(circuit);
}

/** Rebuilds the diagram from text. Throws when a part or connector doesn't exist. */
export function parseCircuit(circuit: string): ComponentBuilder {
	// A loose Nano has the shields that something is plugged into
	const builder = arduino.createCircuit({
		i2c: circuit.includes(`${ADDON}:`),
		motors: circuit.includes(`${MOTORS}:`),
	});
	const parts = new Map([[BOARD, builder.board]]);
	if (builder.i2c) parts.set(ADDON, builder.i2c);
	if (builder.motors) parts.set(MOTORS, builder.motors);

	const port = (end: string) => {
		const split = end.indexOf(":");
		const part = parts.get(end.slice(0, split).trim());
		if (split === -1 || !part) throw new Error(`Unknown part in "${end}"`);
		return part.port(end.slice(split + 1).trim());
	};

	for (const line of circuit.split("\n").map((line) => line.trim())) {
		if (!line) continue;

		const part = /^part (\S+) is (\S+)$/.exec(line);
		if (part) {
			const component = PARTS[part[2]];
			if (!component) throw new Error(`Unknown kind of part "${part[2]}"`);
			parts.set(part[1], builder.add(part[1], component));
			continue;
		}
		if (line.startsWith("cable ")) {
			const wires = line
				.slice(6)
				.split(",")
				.map((wire) => {
					const [a, b] = wire.split("<->");
					if (!a || !b) throw new Error(`Can't read the wire "${wire}"`);
					return [port(a), port(b)] as [
						ReturnType<typeof port>,
						ReturnType<typeof port>,
					];
				});
			builder.connectCable(...wires);
			continue;
		}
		throw new Error(`Can't read the line "${line}"`);
	}
	return builder;
}

/**
 * The wiring a set of blocks needs, worked out by the same code generators that
 * build the student's own circuit. The generator is shared with the editor, so
 * the caller's `restore` puts it back the way the editor left it.
 */
export function circuitForBlocks(
	workspace: Blockly.Workspace,
	restore: () => void,
): string {
	try {
		// The generator only reads blocks, which an off-screen workspace has too
		arduino.init(workspace as any);
		for (const block of workspace.getTopBlocks(true)) {
			try {
				arduino.blockToCode(block);
			} catch {
				// A block that can't generate code has no wiring either
			}
		}
		return serializeCircuit(arduino.builder);
	} finally {
		restore();
	}
}

/**
 * The wiring of the blocks that are in the editor right now. It is worked out
 * again every time, never read from what the generator happened to hold: that
 * can be left over from another program, or from a snippet's wiring.
 */
export function currentCircuit(
	workspace: Blockly.Workspace | undefined,
): string {
	if (!workspace?.getAllBlocks(false).length) return "";
	try {
		arduino.workspaceToCode(workspace);
		return serializeCircuit(arduino.builder);
	} catch {
		return "";
	}
}
