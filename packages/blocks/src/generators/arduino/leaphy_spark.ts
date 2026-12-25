import type { Arduino } from "../arduino";
import { spark_sensor_config } from "../utils";
import { Dependencies } from "./dependencies";

export interface SparkSensorConfig {
	pin: number;
	name: string;
	/** Block message for the sensor, and the number that follows it (for the buttons) */
	message: [string, number?];
	type: "digital" | "analog";
}

export const sparkSensors: Record<string, SparkSensorConfig> = {
	left_line_sensor: {
		name: "Spark left line sensor",
		message: ["LEAPHY_SPARK_LEFT_LINE_SENSOR"],
		type: "digital",
		pin: 3,
	},
	right_line_sensor: {
		name: "Spark right line sensor",
		message: ["LEAPHY_SPARK_RIGHT_LINE_SENSOR"],
		type: "digital",
		pin: 4,
	},
	button_1: {
		name: "Spark button 1",
		message: ["LEAPHY_SPARK_BUTTON", 1],
		type: "digital",
		pin: 7,
	},
	button_2: {
		name: "Spark button 2",
		message: ["LEAPHY_SPARK_BUTTON", 2],
		type: "digital",
		pin: 6,
	},
	button_3: {
		name: "Spark button 3",
		message: ["LEAPHY_SPARK_BUTTON", 3],
		type: "digital",
		pin: 5,
	},
	left_ambient: {
		name: "Spark left ambient light",
		message: ["LEAPHY_SPARK_LEFT_AMBIENT_LIGHT_SENSOR"],
		type: "analog",
		pin: 1,
	},
	right_ambient: {
		name: "Spark right ambient light",
		message: ["LEAPHY_SPARK_RIGHT_AMBIENT_LIGHT_SENSOR"],
		type: "analog",
		pin: 0,
	},
	potentiometer: {
		name: "Spark potentiometer",
		message: ["LEAPHY_SPARK_POTENTIOMETER"],
		type: "analog",
		pin: 2,
	},
};

// Full scale of the ADS1115 in single-ended mode at the default gain
export const SPARK_ANALOG_MAX = 32767;

export function setupSparkGPIO(arduino: Arduino) {
	arduino.addDependency(Dependencies.TCA9354_GPIO);
	arduino.addInclude("TCA9534", "#include <TCA9534.h>");
	arduino.addDefinition("spark-digital", "TCA9534 sparkGPIO;\n");
	arduino.addSetup("spark-digital", "Wire.begin();\n  sparkGPIO.attach(Wire);");
}

// Returns the raw read expression for a Spark sensor, setting up the required hardware
export function readSparkSensor(arduino: Arduino, sensorType: string) {
	const sensor = sparkSensors[sensorType];
	if (!sensor) return "0";

	if (sensor.type === "digital") {
		setupSparkGPIO(arduino);
		arduino.addSetup(
			`spark-${sensorType}`,
			`sparkGPIO.config(${sensor.pin}, TCA9534::Config::IN);`,
		);

		return `(sparkGPIO.input(${sensor.pin}) ? 1 : 0)`;
	}

	arduino.addDependency(Dependencies.ADS1X15_ADS);
	arduino.addInclude("ADS1X15", "#include <Adafruit_ADS1X15.h>");
	arduino.addDefinition("spark-analog", "Adafruit_ADS1115 ads;\n");
	arduino.addSetup(
		"spark-analog",
		"  if (!ads.begin(0x48)) {\n" +
			'    Serial.println("Check Connections. No Spark Analog detected.");\n' +
			"  }",
	);

	return `ads.readADC_SingleEnded(${sensor.pin})`;
}

export default function getCodeGenerators(arduino: Arduino) {
	arduino.forBlock.leaphy_spark_led = (block) => {
		setupSparkGPIO(arduino);
		const red = arduino.valueToCode(block, "RED", arduino.ORDER_ATOMIC) || "0";
		const green =
			arduino.valueToCode(block, "GREEN", arduino.ORDER_ATOMIC) || "0";
		const blue =
			arduino.valueToCode(block, "BLUE", arduino.ORDER_ATOMIC) || "0";

		arduino.addSetup(
			"spark-led",
			"sparkGPIO.config(0, TCA9534::Config::OUT);\n" +
				"  sparkGPIO.config(1, TCA9534::Config::OUT);\n" +
				"  sparkGPIO.config(2, TCA9534::Config::OUT);",
		);

		const debug = arduino.createDebug("rgb-led", {
			type: "rgb",
			values: 3,
			name: arduino.debugName("DEBUG_SPARK_RGB"),
		});

		return `sparkGPIO.output(2, ${debug(`(${red}) ? 255 : 0`, 0)});
sparkGPIO.output(1, ${debug(`(${green}) ? 255 : 0`, 1)});
sparkGPIO.output(0, ${debug(`(${blue}) ? 255 : 0`, 2)});\n`;
	};

	arduino.forBlock.leaphy_spark_read = (block) => {
		const sensorType = block.getFieldValue("SPARK_SENSOR");
		const sensor = sparkSensors[sensorType];
		if (!sensor) return ["0", arduino.ORDER_ATOMIC];

		const [message, number] = sensor.message;
		const label = arduino.debugName(message) + (number ? ` ${number}` : "");
		const debug = arduino.createDebug(`spark-${sensorType}`, {
			type: "basic",
			name: arduino.debugName("DEBUG_SPARK_SENSOR", label),
			values: 1,
			simulation: sensorType,
		});

		return [debug(readSparkSensor(arduino, sensorType)), arduino.ORDER_ATOMIC];
	};
}
