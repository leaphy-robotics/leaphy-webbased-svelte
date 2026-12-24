import { WireColor } from "@leaphy-robotics/schemas";
import * as blocklyBlocks from "blockly/blocks";
import * as Blockly from "blockly/core";
import { beforeEach, describe, expect, it } from "vitest";
import { blocks } from "../src/blocks";
import registerExtensions from "../src/extensions";
import { PinMapping, PinSelectorField } from "../src/fields/pinSelector";
import arduino from "../src/generators/arduino";
import translations from "../src/msg/translations";
import "@blockly/field-bitmap";

const { BLACK, ORANGE, RED, WHITE, YELLOW } = WireColor;

Blockly.setLocale(translations.en);
PinSelectorField.processPinMappings(PinMapping.UNIFIED);
Blockly.fieldRegistry.register("field_pin_selector", PinSelectorField);
registerExtensions(Blockly);
Blockly.common.defineBlocksWithJsonArray(Object.values(blocklyBlocks));
Blockly.common.defineBlocksWithJsonArray(blocks);

describe("circuit schema", () => {
	let workspace: Blockly.Workspace;
	let stack: Blockly.Connection;

	const add = (type: string, fields: Record<string, string> = {}) => {
		const block = workspace.newBlock(type);
		block.initModel();
		for (const [field, value] of Object.entries(fields)) {
			block.setFieldValue(value, field);
		}

		if (block.previousConnection) {
			stack.connect(block.previousConnection);
			stack = block.nextConnection as Blockly.Connection;
			return block;
		}

		const print = workspace.newBlock("leaphy_serial_print_line");
		print
			.getInput("VALUE")
			?.connection?.connect(block.outputConnection as Blockly.Connection);
		stack.connect(print.previousConnection as Blockly.Connection);
		stack = print.nextConnection as Blockly.Connection;
		return block;
	};

	/** The color of the wire on every port of the given component */
	const wires = (component: string) => {
		arduino.workspaceToCode(workspace);

		const result: Record<string, string> = {};
		for (const wire of arduino.builder?.wires ?? []) {
			if (wire.componentA === component) result[wire.portA] = wire.color;
			if (wire.componentB === component) result[wire.portB] = wire.color;
		}
		return result;
	};

	beforeEach(() => {
		arduino.boardType = "l_nano";
		arduino.robotType = "l_starling";
		arduino.shields = { i2c: false, motors: false };
		workspace = new Blockly.Workspace();
		stack = workspace.newBlock("leaphy_start").getInput("STACK")
			?.connection as Blockly.Connection;
	});

	it("powers the LED of a digital write from the rail and sinks it into the pin", () => {
		add("leaphy_io_digitalwrite", { PIN: "13" });
		arduino.workspaceToCode(workspace);

		expect(arduino.builder?.wires).toMatchObject([
			{
				componentA: "murphy",
				portA: "13",
				componentB: "led-13",
				portB: "GND",
				color: BLACK,
			},
			{
				componentA: "murphy",
				portA: "13.3V3",
				componentB: "led-13",
				portB: "VCC",
				color: RED,
			},
		]);
	});

	it("doesn't draw wires twice when a pin is written multiple times", () => {
		add("leaphy_io_digitalwrite", { PIN: "13" });
		add("leaphy_io_digitalwrite", { PIN: "13" });
		arduino.workspaceToCode(workspace);

		expect(arduino.builder?.wires).toHaveLength(2);
	});

	it.each([
		["leaphy_i2c_gesture", "gesture-null"],
		["leaphy_tmp102_read_temperature", "temperature-null"],
		["leaphy_tof_get_distance", "tof-null"],
		["leaphy_gas_sensor", "gas-null"],
	])("uses the 4 pin cable for %s", (type, component) => {
		add(type);

		expect(wires(component)).toEqual({
			SDA: ORANGE,
			SCL: WHITE,
			VCC: RED,
			GND: BLACK,
		});
	});

	it("anchors the 4 pin cable on GND for the ultrasonic sensor", () => {
		add("leaphy_sonar_read");

		expect(wires("ultrasonic-17-16")).toEqual({
			VCC: ORANGE,
			TRIG: WHITE,
			ECHO: RED,
			GND: BLACK,
		});
	});

	it("keeps the 3 pin cable in order with yellow on the signal", () => {
		add("digital_read", { PIN: "2" });
		add("analog_read", { PIN: "A0" });
		add("leaphy_servo_write", { SERVO_PIN: "3" });

		const threePin = (signal: string, vcc: string, gnd: string) => ({
			[signal]: YELLOW,
			[vcc]: BLACK,
			[gnd]: RED,
		});
		expect(wires("digital-2")).toEqual(threePin("Out", "3V3", "GND"));
		expect(wires("analog-A0")).toEqual(threePin("Out", "VCC", "GND"));
		expect(wires("servo-3")).toEqual(threePin("pulse", "vcc", "gnd"));
	});

	it("puts a button between the pin and its own ground for a pull-up", () => {
		add("digital_read_pullup", { PIN: "7" });

		expect(wires("button-7")).toEqual({ Out: RED, GND: BLACK });
		expect(ports("button-7")).toEqual({ Out: "murphy:7", GND: "murphy:7.GND" });
	});

	it("keeps the pull-up on when the pin is also read without one", () => {
		add("digital_read_pullup", { PIN: "7" });
		add("digital_read", { PIN: "7" });

		const code = arduino.workspaceToCode(workspace);
		expect(code).toContain("pinMode(7, INPUT_PULLUP);");
		expect(code).not.toContain("pinMode(7, INPUT);");
	});

	/** Which port of the board every port of the given component is on */
	const ports = (component: string) => {
		arduino.workspaceToCode(workspace);

		const result: Record<string, string> = {};
		for (const wire of arduino.builder?.wires ?? []) {
			const a = `${wire.componentA}:${wire.portA}`;
			const b = `${wire.componentB}:${wire.portB}`;
			if (wire.componentA === component) result[wire.portA] = b;
			if (wire.componentB === component) result[wire.portB] = a;
		}
		return result;
	};

	/** The boards that are plugged into each other, from left to right */
	const boards = () => {
		arduino.workspaceToCode(workspace);
		return arduino.builder?.components
			.find(({ components }) =>
				components.some(({ id }) => id === arduino.builder?.board.id),
			)
			?.components.map(({ id }) => id);
	};

	it("draws the motors of the Original on its motor board", () => {
		arduino.robotType = "l_original";
		add("leaphy_original_move_motors", { MOTOR_DIRECTION: "1" });
		add("leaphy_original_set_motor", { MOTOR_TYPE: "9" });

		expect(boards()).toEqual(["motor-shield", "murphy", "murphy-i2c"]);
		expect(ports("motor-left")).toEqual({
			"+": "motor-shield:A+",
			"-": "motor-shield:A-",
		});
		expect(ports("motor-right")).toEqual({
			"+": "motor-shield:B+",
			"-": "motor-shield:B-",
		});
		expect(wires("motor-left")).toEqual({ "+": RED, "-": BLACK });
		expect(arduino.builder?.wires).toHaveLength(4);
	});

	it("keeps the RGB LED of the Original away from its motor pins", () => {
		arduino.robotType = "l_original";
		add("leaphy_original_set_led");

		expect(ports("rgb")).toEqual({
			R: "murphy:5",
			G: "murphy:6",
			B: "murphy:7",
			GND: "murphy:D8",
		});
	});

	it("still has a circuit for an Original with an Uno", () => {
		arduino.robotType = "l_original";
		arduino.boardType = "l_uno";
		add("leaphy_original_move_motors");
		add("leaphy_original_set_led");
		add("leaphy_sonar_read");

		expect(boards()).toContain("motor-shield");
	});

	it("wires the parts of the Flitz to its own shield", () => {
		arduino.robotType = "l_flitz_nano";
		add("leaphy_flitz_nano_read_stomach_sensor");
		add("leaphy_flitz_nano_read_hand_sensor");
		add("leaphy_flitz_led");
		add("leaphy_servo_write", { SERVO_PIN: "3" });
		add("leaphy_i2c_gesture");

		expect(boards()).toEqual(["delphi"]);
		expect(ports("belly-sensor")).toEqual({
			Out: "delphi:D2",
			"3V3": "delphi:D2.3V3",
			GND: "delphi:D2.GND",
		});
		expect(ports("hand-sensor")).toEqual({
			Out: "delphi:A0",
			VCC: "delphi:A0.3V3",
			GND: "delphi:A0.GND",
		});
		expect(ports("nose-light")).toEqual({
			R: "delphi:D11",
			G: "delphi:D10",
			B: "delphi:D9",
			GND: "delphi:D8",
		});
		expect(ports("servo-3")).toMatchObject({ pulse: "delphi:3" });
		expect(ports("gesture-null")).toMatchObject({
			SDA: "delphi:SDA",
			SCL: "delphi:SCL",
		});
	});

	it("only draws a motor board for the Original", () => {
		add("leaphy_original_move_motors");

		expect(boards()).toEqual(["murphy", "murphy-i2c"]);
		expect(arduino.builder?.wires).toEqual([]);
	});

	describe("a loose Nano", () => {
		const SONAR = { TRIG_PIN: "DEFAULT", ECHO_PIN: "DEFAULT" };
		const onMurphy = {
			VCC: "murphy:17.3V3",
			TRIG: "murphy:17",
			ECHO: "murphy:16",
			GND: "murphy:17.GND",
		};
		const onShield = {
			VCC: "murphy-i2c:VCC",
			TRIG: "murphy-i2c:TRIG",
			ECHO: "murphy-i2c:ECHO",
			GND: "murphy-i2c:GND",
		};

		beforeEach(() => {
			arduino.robotType = "l_nano";
		});

		it("has no shields when no block needs them", () => {
			add("leaphy_sonar_read", SONAR);

			expect(boards()).toEqual(["murphy"]);
			expect(ports("ultrasonic-17-16")).toEqual(onMurphy);
		});

		it("gets the motor shield with a motor block", () => {
			add("leaphy_original_set_motor", { MOTOR_TYPE: "9" });

			expect(boards()).toEqual(["motor-shield", "murphy"]);
			expect(ports("motor-left")).toEqual({
				"+": "motor-shield:A+",
				"-": "motor-shield:A-",
			});
		});

		it("gets the I2C shield with an I2C channel, also for a sonar before it", () => {
			add("leaphy_sonar_read", SONAR);
			add("i2c_use_channel", { CHANNEL: "2" });

			expect(boards()).toEqual(["murphy", "murphy-i2c"]);
			expect(ports("ultrasonic-17-16")).toEqual(onShield);
		});

		it("shows the shields that are chosen", () => {
			arduino.shields = { i2c: true, motors: true };
			add("leaphy_sonar_read", SONAR);

			expect(boards()).toEqual(["motor-shield", "murphy", "murphy-i2c"]);
			expect(ports("ultrasonic-17-16")).toEqual(onShield);
		});

		it("wires a sonar the same way with a Nano ESP32", () => {
			arduino.boardType = "l_nano_esp32";
			add("leaphy_sonar_read", SONAR);

			expect(Object.values(ports("ultrasonic-A3-A2"))).toEqual(
				expect.arrayContaining(["murphy:A3", "murphy:A2", "murphy:A3.3V3"]),
			);
		});
	});

	it("leaves the boards of a robot alone, whatever shields are chosen", () => {
		arduino.shields = { i2c: false, motors: true };

		expect(boards()).toEqual(["murphy", "murphy-i2c"]);
	});
});
