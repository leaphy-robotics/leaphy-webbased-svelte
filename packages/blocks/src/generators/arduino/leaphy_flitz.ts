import {
	LightSensor,
	LineSensor,
	RGBFlitz,
} from "@leaphy-robotics/schemas/src";
import type { Arduino } from "../arduino";

function getCodeGenerators(arduino: Arduino) {
	arduino.forBlock.leaphy_flitz_read_stomach_sensor = (block) => {
		const sensorType = block.getFieldValue("SENSOR_TYPE");

		let code = "";
		let setup = "";
		if (sensorType === "1") {
			setup =
				"pinMode(8, OUTPUT);\n  pinMode(9, OUTPUT);\n  pinMode(10, INPUT);\n  digitalWrite(8, LOW);\n  digitalWrite(9, HIGH);\n";
			code = "digitalRead(10)";
		} else if (sensorType === "2") {
			setup =
				"pinMode(8, INPUT);\n  pinMode(9, OUTPUT);\n  pinMode(10, OUTPUT);\n  digitalWrite(8, LOW);\n  digitalWrite(9, HIGH);\n";
			code = "digitalRead(8)";
		}
		arduino.addSetup("setup_flitz_stomach", setup, false);
		return [code, arduino.ORDER_ATOMIC];
	};

	arduino.forBlock.leaphy_flitz_nano_read_stomach_sensor = () => {
		if (arduino.builder) {
			const sensor = arduino.builder.add("belly-sensor", LineSensor);
			arduino.builder.connectCable(
				[arduino.builder.board.port("D2.GND"), sensor.port("GND")],
				[arduino.builder.board.port("D2.3V3"), sensor.port("3V3")],
				[arduino.builder.board.port("D2"), sensor.port("Out")],
			);
		}
		const setup = "pinMode(2, INPUT);";
		const code = "digitalRead(2)";
		arduino.addSetup("setup_flitz_stomach", setup, false);
		return [code, arduino.ORDER_ATOMIC];
	};

	arduino.forBlock.leaphy_flitz_read_hand_sensor = () => {
		arduino.addSetup(
			"setup_flitz_hand",
			"pinMode(14, OUTPUT);\n pinMode(15, OUTPUT);\n pinMode(2, INPUT);\n digitalWrite(14, HIGH);\n digitalWrite(15, LOW);\n",
			false,
		);
		const code = "analogRead(2)";
		return [code, arduino.ORDER_ATOMIC];
	};

	arduino.forBlock.leaphy_flitz_nano_read_hand_sensor = () => {
		if (arduino.builder) {
			const sensor = arduino.builder.add("hand-sensor", LightSensor);
			arduino.builder.connectCable(
				[arduino.builder.board.port("A0"), sensor.port("Out")],
				[arduino.builder.board.port("A0.3V3"), sensor.port("VCC")],
				[arduino.builder.board.port("A0.GND"), sensor.port("GND")],
			);
		}
		arduino.addSetup("setup_flitz_hand", "pinMode(A0, INPUT);", false);
		const code = "analogRead(A0)";
		return [code, arduino.ORDER_ATOMIC];
	};

	arduino.forBlock.leaphy_flitz_led = (block) => {
		const flitz_red =
			arduino.valueToCode(block, "FLITZ_LED_R", arduino.ORDER_ATOMIC) || "0";
		const flitz_green =
			arduino.valueToCode(block, "FLITZ_LED_G", arduino.ORDER_ATOMIC) || "0";
		const flitz_blue =
			arduino.valueToCode(block, "FLITZ_LED_B", arduino.ORDER_ATOMIC) || "0";

		let code: string;
		if (arduino.boardType.includes("nano")) {
			if (arduino.builder) {
				const led = arduino.builder.add("nose-light", RGBFlitz);
				arduino.builder.connectCable(
					[arduino.builder.board.port("D11"), led.port("R")],
					[arduino.builder.board.port("D10"), led.port("G")],
					[arduino.builder.board.port("D9"), led.port("B")],
					[arduino.builder.board.port("D8"), led.port("GND")],
				);
			}

			// Ground is connected to pin 8 on the nano, so it needs to be pulled LOW
			arduino.addSetup(
				"setup_flitz_nano_rgb",
				"pinMode(8, OUTPUT);\n  digitalWrite(8, LOW);",
				false,
			);
			code =
				`analogWrite(11, ${flitz_red});\n` +
				`analogWrite(10, ${flitz_green});\n` +
				`analogWrite(9, ${flitz_blue});\n`;
		} else {
			code =
				`analogWrite(3, ${flitz_red});\n` +
				`analogWrite(5, ${flitz_green});\n` +
				`analogWrite(6, ${flitz_blue});\n`;
		}

		return code;
	};
}

export default getCodeGenerators;
