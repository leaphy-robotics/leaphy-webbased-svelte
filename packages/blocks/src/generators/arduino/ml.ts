import { type Class, ml } from "../../categories/ml";
import type { Arduino } from "../arduino";
import { addBluetoothInclude } from "./bluetooth";
import { Dependencies } from "./dependencies";
import { isTensorFlowLiteModel } from "./mlModel";

function getClassName(classData: Class) {
	return `class_${classData.name.replaceAll(" ", "_")}`;
}

const MAX_PACKET_SIZE = 128;

function getCodeGenerators(arduino: Arduino) {
	// Dual-mode operation: configures BLE communication for data collection phase
	function addBluetoothDetails() {
		addBluetoothInclude(arduino);

		const inputSize = ml.sensors
			.getItems()
			.reduce((acc, sensor) => acc + sensor.type.values, 0);

		const packetSize = Math.min(MAX_PACKET_SIZE, inputSize * 4) + 4;
		const outputSize = ml.classes.getItems().length;

		arduino.addDefinition(
			"bluetooth",
			`float inputBuffer[${inputSize}];
byte packetBuffer[${packetSize}];
BLECharacteristic *input;
bool outputBuffer[${outputSize}];

class OutputCallbacks : public BLECharacteristicCallbacks {
  void onWrite(BLECharacteristic *characteristic) {
    if (characteristic->getLength() != sizeof(outputBuffer)) return;
    memcpy(outputBuffer, characteristic->getData(), sizeof(outputBuffer));
  }
};
OutputCallbacks outputCallbacks;
`,
		);

		arduino.addSetup(
			"bluetooth",
			`BLEDevice::init("Leaphy ML");
  BLEServer *mlServer = BLEDevice::createServer();
  mlServer->advertiseOnDisconnect(true);
  BLEService *mlService = mlServer->createService("${ml.trainingID}");
  input = mlService->createCharacteristic("f0e84eb0-f3ed-495c-926c-b2e3815415a7", BLECharacteristic::PROPERTY_NOTIFY);
  mlService->createCharacteristic("6f1c1de7-bc7d-4bcb-a30e-918b82d115e8", BLECharacteristic::PROPERTY_WRITE)->setCallbacks(&outputCallbacks);
  mlService->start();
  BLEDevice::getAdvertising()->addServiceUUID("${ml.trainingID}");
  BLEDevice::getAdvertising()->setScanResponse(true);
  BLEDevice::startAdvertising();`,
		);
	}

	// Adds the generated model, with the buffers it reads from and writes to
	function addModelDetails() {
		const inputSize = ml.sensors
			.getItems()
			.reduce((acc, sensor) => acc + sensor.type.values, 0);

		arduino.addDefinition("ml_model", ml.modelHeaders || "");
		arduino.addDefinition(
			"ml_buffers",
			`float ml_input[${inputSize}];\nfloat ml_output[${ml.classes.getItems().length}];`,
		);
	}

	// TensorFlow Lite integration, only used by projects that were trained before models were converted in the browser
	function addTensorFlowDetails() {
		arduino.addDependency(Dependencies.TENSORFLOW_ESP32);
		arduino.addInclude(
			"tensorflow",
			"#include <TensorFlowLite_ESP32.h>\n" +
				'#include "tensorflow/lite/micro/all_ops_resolver.h"\n' +
				'#include "tensorflow/lite/micro/micro_error_reporter.h"\n' +
				'#include "tensorflow/lite/micro/micro_interpreter.h"\n' +
				'#include "tensorflow/lite/schema/schema_generated.h"',
		);

		arduino.addDefinition("tensorflow_model", ml.modelHeaders || "");

		arduino.addDefinition(
			"tensorflow",
			"tflite::ErrorReporter* error_reporter = nullptr;\n" +
				"const tflite::Model* model = nullptr;\n" +
				"tflite::MicroInterpreter* interpreter = nullptr;\n" +
				"TfLiteTensor* input = nullptr;\n" +
				"TfLiteTensor* output = nullptr;\n" +
				"constexpr int kTensorArenaSize = 250 * 1024;\n" +
				"uint8_t tensor_arena[kTensorArenaSize];",
		);

		// TensorFlow Lite micro setup with memory allocation and model loading
		arduino.addDeclaration(
			"tensorflow",
			"bool setupTensorFlow() {\n" +
				"    static tflite::MicroErrorReporter micro_error_reporter;\n" +
				"    error_reporter = &micro_error_reporter;\n" +
				"    \n" +
				"    // Map the model into a usable data structure\n" +
				"    model = tflite::GetModel(model_data);\n" +
				"    if (model == nullptr) {\n" +
				'        Serial.println("ERROR: Failed to load model!");\n' +
				"        return false;\n" +
				"    }\n" +
				"    \n" +
				"    if (model->version() != TFLITE_SCHEMA_VERSION) {\n" +
				'        Serial.printf("ERROR: Model schema version mismatch! Model: %d, Expected: %d\\n",\n' +
				"                      model->version(), TFLITE_SCHEMA_VERSION);\n" +
				"        return false;\n" +
				"    }\n" +
				'    Serial.println("Schema version OK");\n' +
				"    \n" +
				"    static tflite::AllOpsResolver resolver;\n" +
				"    \n" +
				"    static tflite::MicroInterpreter static_interpreter(\n" +
				"        model, resolver, tensor_arena, kTensorArenaSize, error_reporter);\n" +
				"    interpreter = &static_interpreter;\n" +
				"    \n" +
				"    TfLiteStatus allocate_status = interpreter->AllocateTensors();\n" +
				"    if (allocate_status != kTfLiteOk) {\n" +
				'        Serial.printf("ERROR: AllocateTensors() failed with status: %d\\n", allocate_status);\n' +
				'        Serial.printf("Free heap after failed allocation: %d bytes\\n", ESP.getFreeHeap());\n' +
				"        return false;\n" +
				"    }\n" +
				"    input = interpreter->input(0);\n" +
				"    output = interpreter->output(0);\n" +
				"    \n" +
				"    return true;\n" +
				"}",
		);

		arduino.addSetup("tensorflow", "setupTensorFlow();\n");
	}

	// Dual-mode code generation: data collection vs inference
	arduino.forBlock.ml_classify = () => {
		if (ml.generateInference) {
			const isTFLite = isTensorFlowLiteModel(ml.modelHeaders);
			if (isTFLite) addTensorFlowDetails();
			else addModelDetails();

			const input = isTFLite ? "input->data.f" : "ml_input";
			const output = isTFLite ? "output->data.f" : "ml_output";
			const predict = isTFLite
				? "interpreter->Invoke();"
				: "ml_predict(ml_input, ml_output);";

			let offset = 0;
			return `${ml.sensors
				.getItems()
				.map((sensor) => {
					const code = sensor.type.getValues(
						arduino,
						(node, value) => `${input}[${offset + node}] = ${value};\n`,
						sensor.settings,
					);

					offset += sensor.type.values;
					return code;
				})
				.join("")}${predict}\n\n${ml.classes
				.getItems()
				.map(
					(classData, index) =>
						`float ${getClassName(classData)}_prob = ${output}[${index}];\n`,
				)
				.join(
					"",
				)}\nint predicted_class = 0;\nfloat max_prob = 0;\n\n${ml.classes
				.getItems()
				.map(
					(classData, index) =>
						`if (${getClassName(classData)}_prob > max_prob) {\n  predicted_class = ${index};\n  max_prob = ${getClassName(classData)}_prob;\n}\n`,
				)
				.join("")}`;
		}

		addBluetoothDetails();

		const inputSize = ml.sensors
			.getItems()
			.reduce((acc, sensor) => acc + sensor.type.values, 0);
		const pageCount = Math.ceil((inputSize * 4) / MAX_PACKET_SIZE);

		let offset = 0;
		let code = `delay(10);\n${ml.sensors
			.getItems()
			.map((sensor) => {
				const code = sensor.type.getValues(
					arduino,
					(node, value) => `inputBuffer[${offset + node}] = ${value};\n`,
					sensor.settings,
				);

				offset += sensor.type.values;
				return code;
			})
			.join("")}\n`;

		for (let pageIndex = 0; pageIndex < pageCount; pageIndex++) {
			code += `packetBuffer[0] = ${pageIndex};\n`;
			code += `packetBuffer[1] = ${pageCount};\n`;
			code += `memcpy(&packetBuffer[4], &inputBuffer[${(pageIndex * MAX_PACKET_SIZE) / 4}], ${Math.min(MAX_PACKET_SIZE, (inputSize - (pageIndex * MAX_PACKET_SIZE) / 4) * 4)});\n`;
			code += `input->setValue(packetBuffer, sizeof(packetBuffer));\ninput->notify();\n`;
		}

		return code;
	};

	arduino.forBlock.ml_certainty = (block) => {
		const classIndex = ml.classes.getItemIndex(block.getFieldValue("CLASS"));
		if (ml.generateInference) {
			return [`(predicted_class == ${classIndex})`, arduino.ORDER_ATOMIC];
		}

		return [`outputBuffer[${classIndex}]`, arduino.ORDER_ATOMIC];
	};
}

export default getCodeGenerators;
