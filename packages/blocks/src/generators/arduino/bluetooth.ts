// Encode a string into a UUID-like format
import type { Arduino } from "../arduino";
import { Dependencies } from "./dependencies";

// UUID used to identify Leaphy's control service
export const SERVICE_UUID = "33c7afab-1609-4a7e-861d-9cfbefb33541";

export function encodeStringToUUID(str: string) {
	// Convert string to hex
	const hex = str
		.split("")
		.map((c) => c.charCodeAt(0).toString(16).padStart(2, "0"))
		.join("");

	// Pad or truncate to fit UUID format (32 hex chars needed)
	const paddedHex = hex.padEnd(32, "0").substring(0, 32);

	// Format as UUID: xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx
	return [
		paddedHex.substring(0, 8),
		paddedHex.substring(8, 12),
		paddedHex.substring(12, 16),
		paddedHex.substring(16, 20),
		paddedHex.substring(20, 32),
	].join("-");
}

// Decode a UUID back to the original string
export function decodeUUIDToString(uuid: string) {
	// Remove dashes to get the hex data
	const hex = uuid.replace(/-/g, "");

	// Convert hex back to string
	return hex
		.split(/(\w\w)/g)
		.filter((p) => p)
		.map((c) => String.fromCharCode(Number.parseInt(c, 16)))
		.join("")
		.replace(/\0+$/, "");
}

export function addArduinoBLESupport(arduino: Arduino) {
	arduino.addDependency(Dependencies.ARDUINO_BLE);
	arduino.addInclude("bluetooth", "#include <ArduinoBLE.h>");
	arduino.addDefinition(
		"ble_in_use",
		"#if defined(ESP32)\n" +
			"// Core 3.x frees BLE controller RAM at boot unless something claims it.\n" +
			"// ArduinoBLE doesn't, so claim it here. Harmless on core 2.x.\n" +
			'extern "C" bool bleInUse(void) { return true; }\n' +
			"#endif",
	);
}

function getCodeGenerators(arduino: Arduino) {
	arduino.forBlock.ble_setup = (block) => {
		addArduinoBLESupport(arduino);

		const keys = Array.from(
			new Set(
				block.workspace
					.getBlocksByType("ble_is_pressed")
					.map((block) => block.getFieldValue("KEY") as string),
			).values(),
		);

		arduino.addDefinition(
			"BLE",
			`BLEService controlService("${SERVICE_UUID}");\n\n${keys
				.map(
					(key) =>
						`BLEByteCharacteristic ${key}Characteristic("${encodeStringToUUID(key)}", BLEWrite);`,
				)
				.join("\n")}`,
		);

		const name = block.getFieldValue("NAME");
		arduino.addSetup(
			"BLE",
			`if (!BLE.begin()) {\n    Serial.println("starting Bluetooth® Low Energy module failed!");\n\n    while (1);\n  }\n\n  BLE.setLocalName("${name}");\n  BLE.setDeviceName("${name}");\n  BLE.setAdvertisedService(controlService);\n\n${keys
				.map(
					(key) => `  controlService.addCharacteristic(${key}Characteristic);`,
				)
				.join(
					"\n",
				)}\n  BLE.addService(controlService);\n\n  BLE.advertise();\n`,
		);

		return "";
	};

	arduino.forBlock.ble_update = () => {
		addArduinoBLESupport(arduino);

		return "BLE.poll();\n";
	};

	arduino.forBlock.ble_is_pressed = (block) => {
		addArduinoBLESupport(arduino);

		const key = block.getFieldValue("KEY");
		return [`(${key}Characteristic.value() == 1)`, arduino.ORDER_ATOMIC];
	};
}

export default getCodeGenerators;
