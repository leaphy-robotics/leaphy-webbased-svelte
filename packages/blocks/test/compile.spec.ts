import * as blocklyBlocks from "blockly/blocks";
import * as Blockly from "blockly/core";
import { describe, expect, it } from "vitest";
import { blocks, testConfig } from "../src/blocks";
import registerExtensions from "../src/extensions";
import { PinMapping, PinSelectorField } from "../src/fields/pinSelector";
import arduino from "../src/generators/arduino";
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

describe("compile tests", () => {
	it("claims BLE controller RAM on ESP32", () => {
		const workspace = new Blockly.Workspace();
		const startBlock = workspace.newBlock("leaphy_start");
		const bleSetup = workspace.newBlock("ble_setup");
		startBlock
			.getInput("STACK")
			?.connection?.connect(bleSetup.previousConnection as Blockly.Connection);

		const code = arduino.workspaceToCode(workspace);

		expect(code).toContain("#if defined(ESP32)");
		expect(code).toContain('extern "C" bool bleInUse(void) { return true; }');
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
		const architectures = testConfig[group] || ["l_nano", "l_nano_esp32"];

		architectures.forEach((architecture) => {
			it.concurrent(`${group} blocks should compile on ${architecture}`, async () => {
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
							throw new Error(
								`${blockDef.type} doesn't have a previous connection!`,
							);
						content.connection?.connect(block.previousConnection);
						return;
					}

					const print = workspace.newBlock("leaphy_serial_print_line");
					if (!block.outputConnection)
						throw new Error(
							`${blockDef.type} does not have an output connection!`,
						);
					print.getInput("VALUE")?.connection?.connect(block.outputConnection);

					if (!print.previousConnection)
						throw new Error(`Print block doesn't have a previous connection!`);
					content.connection?.connect(print.previousConnection);
				});

				arduino.boardType = architecture;

				const code = arduino.workspaceToCode(workspace);
				const dependencies = arduino.getDependencies();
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
					const movementDirection = architecture.includes("nano") ? 0 : 1;
					expect(code).toContain(
						`setMotorSpeed(${motorPins.left.join(", ")}, ${movementDirection}, ${movementSpeed});`,
					);
					expect(code).toContain(
						`setMotorSpeed(${motorPins.right.join(", ")}, ${movementDirection}, ${movementSpeed});`,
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

				const res = await fetch(
					`https://testleaphyeasybloqs.com/api/compile/cpp`,
					{
						method: "POST",
						headers: {
							"Content-Type": "application/json",
						},
						body: JSON.stringify({
							source_code: code,
							board:
								architecture === "l_nano"
									? "arduino:avr:nano"
									: "arduino:esp32:nano_nora",
							libraries: dependencies,
						}),
					},
				);

				expect(
					res.ok,
					`${code}\nlibraries: ${dependencies}\n ${(await res.json()).detail}`,
				).toBe(true);
			});
		});
	});
});
