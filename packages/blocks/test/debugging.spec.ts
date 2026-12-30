import { createCompiler } from "@leaphy-robotics/compiler/node";
import { objects } from "@leaphy-robotics/compiler-objects/node";
import * as blocklyBlocks from "blockly/blocks";
import * as Blockly from "blockly/core";
import { afterEach, describe, expect, it } from "vitest";
import { blocks } from "../src/blocks";
import registerExtensions from "../src/extensions";
import { PinMapping, PinSelectorField } from "../src/fields/pinSelector";
import arduino from "../src/generators/arduino";
import translations from "../src/msg/translations";
import "@blockly/field-bitmap";

Blockly.setLocale(translations.en);

PinSelectorField.processPinMappings(PinMapping.UNIFIED);
if (!Blockly.registry.hasItem("field", "field_pin_selector")) {
	Blockly.fieldRegistry.register("field_pin_selector", PinSelectorField);
}

registerExtensions(Blockly);
Blockly.common.defineBlocksWithJsonArray(Object.values(blocklyBlocks));
Blockly.common.defineBlocksWithJsonArray(blocks);

type BlockJson = {
	type: string;
	fields?: Record<string, string | number>;
	inputs?: Record<string, { block: BlockJson }>;
	next?: { block: BlockJson };
};

function print(value: BlockJson): BlockJson {
	return {
		type: "leaphy_serial_print_line",
		inputs: { VALUE: { block: value } },
	};
}

function chain(items: BlockJson[]): BlockJson | undefined {
	let next: BlockJson | undefined;
	for (const item of [...items].reverse()) {
		next = next ? { ...item, next: { block: next } } : item;
	}
	return next;
}

function channel(number: number, items: BlockJson[]): BlockJson {
	return {
		type: "i2c_use_channel",
		fields: { CHANNEL: `${number}` },
		inputs: { DO: { block: chain(items) as BlockJson } },
	};
}

// Every sensor read block with debug output, some of them behind a multiplexer
const sensorReads: BlockJson[] = [
	{ type: "digital_read", fields: { PIN: "3" } },
	{ type: "digital_read_pullup", fields: { PIN: "4" } },
	{ type: "analog_read", fields: { PIN: "14" } },
	{ type: "leaphy_sonar_read" },
	{ type: "leaphy_tof_get_distance" },
	{ type: "leaphy_read_accelerometer", fields: { ACCELEROMETER_AXIS: "0" } },
	{ type: "leaphy_read_gyroscope", fields: { GYROSCOPE_AXIS: "2" } },
	{ type: "leaphy_i2c_gesture" },
	{ type: "leaphy_tmp102_read_temperature" },
	{ type: "leaphy_gas_sensor", fields: { GAS: "eCO2" } },
	{ type: "leaphy_gas_sensor", fields: { GAS: "TVOC" } },
	{ type: "leaphy_get_air_pressure" },
	{ type: "leaphy_rgb_color", fields: { COLOR_TYPE: "0" } },
	{ type: "leaphy_rgb_color", fields: { COLOR_TYPE: "2" } },
];

const workspaceJson = {
	blocks: {
		languageVersion: 0,
		blocks: [
			{
				type: "leaphy_start",
				inputs: {
					STACK: {
						block: chain([
							...sensorReads.map(print),
							// Precedence: a sensor read inside arithmetic
							print({
								type: "math_arithmetic",
								fields: { OP: "MULTIPLY" },
								inputs: {
									A: { block: { type: "leaphy_tof_get_distance" } },
									B: {
										block: {
											type: "math_arithmetic",
											fields: { OP: "MINUS" },
											inputs: {
												A: { block: { type: "leaphy_get_air_pressure" } },
												B: {
													block: { type: "math_number", fields: { NUM: 2 } },
												},
											},
										},
									},
								},
							}),
							// The same sensors on two multiplexer channels
							channel(3, [
								print({ type: "leaphy_tof_get_distance" }),
								print({ type: "leaphy_tmp102_read_temperature" }),
							]),
							channel(5, [print({ type: "leaphy_tof_get_distance" })]),
						]),
					},
				},
			},
		],
	},
};

// Outputs and Spark sensors already had debuggers; compile them along with the rest
const extraBlocks: BlockJson[] = [
	print({ type: "leaphy_spark_read", fields: { SPARK_SENSOR: "button_2" } }),
	print({
		type: "leaphy_spark_read",
		fields: { SPARK_SENSOR: "left_ambient" },
	}),
	{
		type: "leaphy_io_digitalwrite",
		fields: { PIN: "5" },
		inputs: { STATE: { block: { type: "logic_boolean" } } },
	},
	{
		type: "leaphy_servo_write",
		fields: { SERVO_PIN: "6" },
		inputs: {
			SERVO_ANGLE: { block: { type: "math_number", fields: { NUM: 90 } } },
		},
	},
];

const speed = (value: number) => ({
	MOTOR_SPEED: {
		block: { type: "math_number", fields: { NUM: value } },
	},
});

const motors: BlockJson[] = [
	{
		type: "leaphy_original_move_motors",
		fields: { MOTOR_DIRECTION: "1" },
		inputs: speed(100),
	},
	{
		type: "leaphy_original_move_motors",
		fields: { MOTOR_DIRECTION: "3" },
		inputs: speed(100),
	},
	{
		type: "leaphy_original_set_motor",
		fields: { MOTOR_TYPE: "9" },
		inputs: speed(-50),
	},
	{
		type: "leaphy_original_set_motor",
		fields: { MOTOR_TYPE: "10" },
		inputs: speed(50),
	},
	// A speed that is a reading itself, which has its own debugger
	{
		type: "leaphy_original_move_motors",
		fields: { MOTOR_DIRECTION: "2" },
		inputs: { MOTOR_SPEED: { block: { type: "leaphy_sonar_read" } } },
	},
];

function program(items: BlockJson[]) {
	return {
		blocks: {
			languageVersion: 0,
			blocks: [
				{ type: "leaphy_start", inputs: { STACK: { block: chain(items) } } },
			],
		},
	};
}

// The full set doesn't fit in the flash of an AVR Nano, so it compiles in two halves there
const libraryHeavy = [
	"leaphy_read_accelerometer",
	"leaphy_read_gyroscope",
	"leaphy_gas_sensor",
	"leaphy_get_air_pressure",
];
const compileSets: Record<string, BlockJson[][]> = {
	l_nano: [
		[
			...sensorReads.filter((b) => !libraryHeavy.includes(b.type)).map(print),
			channel(3, [print({ type: "leaphy_tof_get_distance" })]),
			...extraBlocks,
		],
		sensorReads.filter((b) => libraryHeavy.includes(b.type)).map(print),
		motors,
	],
	l_nano_esp32: [
		[
			...motors,
			...sensorReads.map(print),
			channel(3, [print({ type: "leaphy_tmp102_read_temperature" })]),
			...extraBlocks,
		],
	],
};

function generate(
	debugging: boolean,
	boardType = "l_nano",
	json: object = workspaceJson,
) {
	const workspace = new Blockly.Workspace();
	Blockly.serialization.workspaces.load(json, workspace);
	arduino.boardType = boardType;
	arduino.debugging = debugging;
	const code = arduino.workspaceToCode(workspace);
	const debuggers = Object.values(arduino.debuggers_);
	workspace.dispose();
	return { code, debuggers };
}

const compiler = createCompiler({ objects });

afterEach(() => {
	arduino.debugging = false;
	arduino.boardType = "l_nano";
});

describe("debug output", () => {
	it("leaves the program alone when debugging is off", () => {
		const { code } = generate(false);
		expect(code).not.toContain("DEBUG_VAL");
		expect(code).not.toContain("_debug_");
		expect(code).toContain(
			"Serial.println((getTOF() * (getAirPressure() - 2)));",
		);
	});

	it("gives every sensor read its own debugger", () => {
		const { code, debuggers } = generate(true);

		const names = debuggers.map((d) => d.name);
		expect(names).toEqual([
			"Digital input 3",
			"Digital input 4",
			"Analog input A0",
			"Distance sensor (trig 17, echo 16)",
			"ToF distance",
			"Accelerometer X",
			"Gyroscope Z",
			"Gesture",
			"Temperature",
			"Gas sensor eCO2",
			"Gas sensor TVOC",
			"Air pressure",
			"Colour sensor",
			"ToF distance (I2C channel 3)",
			"Temperature (I2C channel 3)",
			"ToF distance (I2C channel 5)",
		]);
		expect(debuggers.map((d) => d.id)).toEqual(debuggers.map((_, i) => i));

		const unit = (name: string) => {
			const found = debuggers.find((d) => d.name === name);
			return found?.type === "basic" ? found.unit : undefined;
		};
		expect(unit("ToF distance")).toBe("mm");
		expect(unit("Temperature")).toBe("°C");
		expect(unit("Air pressure")).toBe("hPa");
		expect(unit("Gas sensor eCO2")).toBe("ppm");
		expect(unit("Gas sensor TVOC")).toBe("ppb");
		expect(unit("Accelerometer X")).toBe("g");
		expect(unit("Gyroscope Z")).toBe("°/s");
		expect(debuggers.find((d) => d.name === "Colour sensor")?.type).toBe("rgb");

		// The colour channel picks the value slot of the RGB debugger
		expect(code).toContain("DEBUG_VAL(12, 0, getColor(0))");
		expect(code).toContain("DEBUG_VAL(12, 2, getColor(2))");
		// Wrapping stays a single call, so it binds like the value it wraps
		expect(code).toContain(
			"Serial.println((DEBUG_VAL(4, 0, getTOF()) * (DEBUG_VAL(11, 0, getAirPressure()) - 2)));",
		);
		// The board announces its debuggers from flash, not RAM
		expect(code).toContain('Serial.println(F("\\n_debug_start_[');
		expect(code).not.toContain("debugAnnounce");
	});

	it("re-announces the debuggers on the Nano ESP32, which doesn't reset when the port opens", () => {
		const { code } = generate(true, "l_nano_esp32");

		expect(code).toContain("void debugAnnounce()");
		expect(code).toContain("debugAnnounce();");
	});

	it("shows the speed of the DC motors with the right wheel mirrored", () => {
		const { code, debuggers } = generate(true, "l_nano", program(motors));

		expect(debuggers[0]).toMatchObject({
			name: "Motors",
			type: "motors",
			values: 2,
			max: 255,
		});
		const lines = [
			// Forward and a positive speed are the same direction
			"setMotorSpeed(2, 3, 1, map(DEBUG_VAL(0, 0, 100), 0, 255, 100, 255));",
			"setMotorSpeed(4, 11, 1, map(-DEBUG_VAL(0, 1, -(100)), 0, 255, 100, 255));",
			// Left: the left wheel goes backward
			"setMotorSpeed(2, 3, 0, map(-DEBUG_VAL(0, 0, -(100)), 0, 255, 100, 255));",
			// One motor, the speed has its own sign
			"setMotorSpeed(2, 3, DEBUG_VAL(0, 0, -50));",
			"setMotorSpeed(4, 11, map(-DEBUG_VAL(0, 1, -(50)), 0, 255, 100, 255));",
		];
		for (const line of lines) expect(code).toContain(line);
	});

	it("leaves the DC motors alone when debugging is off", () => {
		const { code } = generate(false, "l_nano", program(motors));

		expect(code).toContain(
			"setMotorSpeed(2, 3, 1, map(100, 0, 255, 100, 255));",
		);
		expect(code).toContain("setMotorSpeed(2, 3, -50);");
		expect(code).not.toContain("DEBUG_VAL");
	});

	for (const [board, sets] of Object.entries(compileSets)) {
		sets.forEach((items, index) => {
			it(`compiles with debugging on for ${board} (set ${index + 1})`, async () => {
				const { code } = generate(true, board, program(items));
				const dependencies = arduino.getDependencies();
				expect(code).toContain("DEBUG_VAL(");

				// Rejects with the error of the compiler when something is wrong
				const compiled = await compiler.compile({
					sketch: code,
					board:
						board === "l_nano" ? "arduino:avr:nano" : "arduino:esp32:nano_nora",
					libraries: [...dependencies],
				});
				expect(compiled.hex ?? compiled.sketch).toBeTruthy();
			}, 60_000);
		});
	}
});
