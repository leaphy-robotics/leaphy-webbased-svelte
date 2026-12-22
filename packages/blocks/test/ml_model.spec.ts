import { beforeEach, describe, expect, it } from "vitest";
import { ml } from "../src/categories/ml";
import { sensorByType } from "../src/categories/ml/sensors";
import arduino from "../src/generators/arduino";
import { generateModelCode } from "../src/generators/arduino/mlModel";

const model = generateModelCode([
	{
		kernel: [
			[1, 2, 3],
			[4, 5, 6],
		],
		bias: [0.1, 0.2, 0.3],
	},
	{
		kernel: [
			[1, -1],
			[2, -2],
			[3, -3],
		],
		bias: [0, 0.5],
	},
]);

describe("ML model code", () => {
	it("stores the weights per unit", () => {
		expect(model).toContain("const float ml_weights_0[3][2] = {");
		expect(model).toContain("{1.00000000e+0f, 4.00000000e+0f}");
		expect(model).toContain("{3.00000000e+0f, 6.00000000e+0f}");
		expect(model).toContain("const float ml_bias_1[2]");
	});

	it("rejects models that failed to train", () => {
		expect(() => generateModelCode([{ kernel: [[NaN]], bias: [0] }])).toThrow(
			"non-finite",
		);
	});
});

describe("ML inference code", () => {
	function classify() {
		return arduino.forBlock.ml_classify(null, arduino) as string;
	}

	beforeEach(() => {
		arduino.setups_ = {};
		arduino.definitions_ = Object.create(null);
		arduino.includes_ = Object.create(null);
		arduino.dependencies.clear();
		arduino.boardType = "l_nano_esp32";

		ml.clear();
		ml.classes.createItem("left");
		ml.classes.createItem("right");
		// The lidar has multiple values, the sensor after it has to start behind all of them
		ml.sensors.createItem({ type: sensorByType.lidar, settings: {} });
		ml.sensors.createItem({
			type: sensorByType.digital,
			settings: { pin: "2" },
		});
		ml.generateInference = true;
	});

	it("runs the generated model without TensorFlow Lite", () => {
		ml.modelHeaders = model;
		const code = classify();
		const offset = sensorByType.lidar.values;

		expect(offset).toBeGreaterThan(1);
		expect(code).toContain(`ml_input[${offset}] = `);
		expect(code).toContain("ml_predict(ml_input, ml_output);");
		expect(Object.values(arduino.definitions_).join("\n")).toContain(
			`float ml_input[${offset + 1}];`,
		);
		expect(arduino.getDependencies().join()).not.toContain("TensorFlow");
	});

	it("keeps supporting projects with a TensorFlow Lite model", () => {
		ml.modelHeaders = "const unsigned char model_data[] = {0x00};";
		const code = classify();

		expect(code).toContain(`input->data.f[${sensorByType.lidar.values}] = `);
		expect(code).toContain("interpreter->Invoke();");
		expect(arduino.getDependencies().join()).toContain("TensorFlow");
	});
});
