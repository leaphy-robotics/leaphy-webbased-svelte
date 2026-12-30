import { createCompiler } from "@leaphy-robotics/compiler/node";
import { objects } from "@leaphy-robotics/compiler-objects/node";
import * as blocklyBlocks from "blockly/blocks";
import * as Blockly from "blockly/core";
import { describe, expect, it } from "vitest";
import { blocks, testConfig } from "../src/blocks";
import registerExtensions from "../src/extensions";
import { PinMapping, PinSelectorField } from "../src/fields/pinSelector";
import arduino from "../src/generators/arduino";
import { encodeStringToUUID } from "../src/generators/arduino/bluetooth";
import translations from "../src/msg/translations";
import type { TestConfig } from "../src/utils";
import "@blockly/field-bitmap";
import SerialState from "../../client/src/lib/state/serial.svelte";

Blockly.setLocale(translations.en);

PinSelectorField.processPinMappings(PinMapping.UNIFIED);
Blockly.fieldRegistry.register("field_pin_selector", PinSelectorField);

registerExtensions(Blockly);
Blockly.common.defineBlocksWithJsonArray(Object.values(blocklyBlocks));
Blockly.common.defineBlocksWithJsonArray(blocks);

function getInputBlock(check: "String" | "Number" | "Boolean", number = 0) {
	switch (check) {
		case "Number": {
			return {
				type: "math_number",
				fields: { NUM: number },
			};
		}
		case "String": {
			return {
				type: "text",
				fields: { TEXT: "" },
			};
		}
		case "Boolean": {
			return {
				type: "logic_boolean",
			};
		}
	}
}

interface TestBlock {
	type: string;
	test: TestConfig;
	args0: {
		type: string;
		name: string;
		check?: "String" | "Number" | "Boolean";
	}[];
}

/** Puts blocks in a program, and generates the code for it */
function generateCode(blocks: TestBlock[], architecture: string) {
	const workspace = new Blockly.Workspace();
	const startBlock = workspace.newBlock("leaphy_start");
	const content = startBlock.getInput("STACK") as Blockly.Input;

	blocks.forEach((blockDef) => {
		const block = workspace.newBlock(blockDef.type);
		if (blockDef.args0) {
			blockDef.args0.forEach((arg) => {
				if (arg.type !== "input_value" || !arg.check) return;

				const blockType = getInputBlock(
					arg.check,
					blockDef.type === "leaphy_original_move_motors" &&
						arg.name === "MOTOR_SPEED"
						? 100
						: 0,
				);
				const valueBlock = workspace.newBlock(blockType.type);
				if (blockType.fields) {
					Object.entries(blockType.fields).forEach(([key, value]) => {
						valueBlock.setFieldValue(value, key);
					});
				}

				if (!valueBlock.outputConnection) return;
				block
					.getInput(arg.name)
					?.connection?.connect(valueBlock.outputConnection);
			});
		}

		block.initModel();
		if (blockDef.test.type === "statement") {
			if (!block.previousConnection)
				throw new Error(`${blockDef.type} doesn't have a previous connection!`);
			content.connection?.connect(block.previousConnection);
			return;
		}

		const print = workspace.newBlock("leaphy_serial_print_line");
		if (!block.outputConnection)
			throw new Error(`${blockDef.type} does not have an output connection!`);
		print.getInput("VALUE")?.connection?.connect(block.outputConnection);

		if (!print.previousConnection)
			throw new Error(`Print block doesn't have a previous connection!`);
		content.connection?.connect(print.previousConnection);
	});

	arduino.boardType = architecture;

	const code = arduino.workspaceToCode(workspace);
	return { code, dependencies: arduino.getDependencies() };
}

const compiler = createCompiler({ objects });

/** Every kind of robot, with the boards that need to be able to run its blocks */
const BOARDS = {
	// The Uno and Mega have all blocks that the Nano has
	l_nano: [
		{ architecture: "l_nano", fqbn: "arduino:avr:nano" },
		{ architecture: "l_uno", fqbn: "arduino:avr:uno" },
		{ architecture: "l_mega", fqbn: "arduino:avr:mega" },
	],
	l_nano_esp32: [
		{ architecture: "l_nano_esp32", fqbn: "arduino:esp32:nano_nora" },
	],
};

describe("compile tests", () => {
	it("gives every Bluetooth key its own characteristic", () => {
		const workspace = new Blockly.Workspace();
		const start = workspace.newBlock("leaphy_start");
		const setup = workspace.newBlock("ble_setup");
		const print = workspace.newBlock("leaphy_serial_print_line");
		const isPressed = workspace.newBlock("ble_is_pressed");
		isPressed.setFieldValue("ArrowUp", "KEY");
		start
			.getInput("STACK")
			?.connection?.connect(setup.previousConnection as Blockly.Connection);
		setup.nextConnection?.connect(
			print.previousConnection as Blockly.Connection,
		);
		print
			.getInput("VALUE")
			?.connection?.connect(isPressed.outputConnection as Blockly.Connection);

		const code = arduino.workspaceToCode(workspace);

		expect(code).toContain("#include <BLEDevice.h>");
		expect(code).toContain(
			`createCharacteristic("${encodeStringToUUID("ArrowUp")}", BLECharacteristic::PROPERTY_WRITE)->setCallbacks(&bluetoothArrowUp);`,
		);
		expect(code).toContain("bluetoothArrowUp.pressed");
		expect([...arduino.getDependencies()]).toEqual([]);
	});

	const testBlocks = blocks.filter((b) => "test" in b) as TestBlock[];
	const groups: Record<string, TestBlock[]> = {};
	testBlocks.forEach((block) => {
		const group = block.test.group || "general";
		if (!(group in groups)) {
			groups[group] = [];
		}

		groups[group].push(block);
	});

	Object.entries(groups).forEach(([group, blocks]) => {
		const kinds = testConfig[group] || ["l_nano", "l_nano_esp32"];
		const boards = kinds.flatMap((kind) => BOARDS[kind]);

		for (const { architecture, fqbn } of boards) {
			it(`${group} blocks should compile on ${architecture}`, async () => {
				const { code, dependencies } = generateCode(blocks, architecture);
				if (group === "original") {
					expect(code).toContain(
						"void setMotorSpeed(int pinDIR, int pinPWM, uint8_t direction, int speed)",
					);
					const motorPins = architecture.includes("nano")
						? { left: [2, 3], right: [4, 11] }
						: { left: [12, 10], right: [13, 11] };
					expect(code).toContain(`setMotorSpeed(${motorPins.left.join(", ")},`);
					expect(code).toContain(
						`setMotorSpeed(${motorPins.right.join(", ")},`,
					);
					for (const pin of [...motorPins.left, ...motorPins.right]) {
						expect(code.split(`pinMode(${pin}, OUTPUT);`)).toHaveLength(2);
					}
					const movementSpeed = architecture.includes("nano")
						? "map(100, 0, 255, 100, 255)"
						: "100";
					expect(code).toContain(
						`setMotorSpeed(${motorPins.left.join(", ")}, 1, ${movementSpeed});`,
					);
					expect(code).toContain(
						`setMotorSpeed(${motorPins.right.join(", ")}, 1, ${movementSpeed});`,
					);
					expect(code).toContain(
						"setMotorSpeed(pinDIR, pinPWM, fpSpeed > 0 ? 1 : 0, abs(fpSpeed));",
					);
					expect(code).not.toContain("-(map(");
					expect(code).not.toContain("pinMode(pinDIR, OUTPUT);");
					expect(code).not.toContain("pinMode(pinPWM, OUTPUT);");
					expect(code).not.toContain("#define");
					expect(code).not.toContain("moveMotors");
					expect(code).not.toContain("switch (");
					expect(code).not.toContain("motor_pins");
					expect(code).not.toContain("setMotorPins");
					expect(code).not.toContain("setMotor(");
					expect(code).not.toContain("Leaphyoriginal1.h");
					expect(dependencies).not.toContain("Leaphy Extensions@1.2.3");
				}
				const { hex, sketch } = await compiler.compile({
					sketch: code,
					board: fqbn,
					libraries: dependencies,
				});
				if (architecture === "l_nano_esp32") {
					// The magic number of a firmware image
					expect(atob(sketch).charCodeAt(0)).toBe(0xe9);
				} else {
					expect(hex).toMatch(/^:[0-9A-F]+\r?\n/);
				}
			}, 60_000);
		}
	});
});
