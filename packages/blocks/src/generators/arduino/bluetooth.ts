// Encode a string into a UUID-like format
import type { Block, Workspace } from "blockly/core";
import type { Arduino } from "../arduino";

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

/** Bluetooth comes with the ESP32 core, so this doesn't need a library */
export function addBluetoothInclude(arduino: Arduino) {
	arduino.addInclude("bluetooth", "#include <BLEDevice.h>");
}

/** The keys that the program looks at, every one gets its own characteristic */
function getUsedKeys(workspace: Workspace): string[] {
	const keys = workspace
		.getBlocksByType("ble_is_pressed")
		.map((block) => block.getFieldValue("KEY") as string);
	return [...new Set(keys)];
}

const keyVariable = (key: string) => `bluetooth${key}`;

function addKeys(arduino: Arduino, { workspace }: Block) {
	addBluetoothInclude(arduino);

	const keys = getUsedKeys(workspace);
	if (!keys.length) return;
	arduino.addDefinition(
		"BLE",
		`class BluetoothKey : public BLECharacteristicCallbacks {
public:
  volatile bool pressed = false;

  void onWrite(BLECharacteristic *characteristic) {
    pressed = characteristic->getLength() == 1 && *characteristic->getData() == 1;
  }
};

${keys.map((key) => `BluetoothKey ${keyVariable(key)};`).join("\n")}`,
	);
}

function getCodeGenerators(arduino: Arduino) {
	arduino.forBlock.ble_setup = (block) => {
		addKeys(arduino, block);

		const addCharacteristics = getUsedKeys(block.workspace).map(
			(key) =>
				`  controlService->createCharacteristic("${encodeStringToUUID(key)}", BLECharacteristic::PROPERTY_WRITE)->setCallbacks(&${keyVariable(key)});\n`,
		);
		arduino.addSetup(
			"BLE",
			`if (!BLEDevice::init(${arduino.quote_(block.getFieldValue("NAME"))})) {
    Serial.println("starting Bluetooth® Low Energy module failed!");

    while (1);
  }

  BLEServer *bluetoothServer = BLEDevice::createServer();
  bluetoothServer->advertiseOnDisconnect(true);

  BLEService *controlService = bluetoothServer->createService("${SERVICE_UUID}");
${addCharacteristics.join("")}  controlService->start();

  BLEDevice::getAdvertising()->addServiceUUID("${SERVICE_UUID}");
  BLEDevice::getAdvertising()->setScanResponse(true);
  BLEDevice::startAdvertising();
`,
		);

		return "";
	};

	// Bluetooth runs in the background. The block stays, because programs have it.
	arduino.forBlock.ble_update = () => "";

	arduino.forBlock.ble_is_pressed = (block) => {
		addKeys(arduino, block);

		return [
			`${keyVariable(block.getFieldValue("KEY"))}.pressed`,
			arduino.ORDER_ATOMIC,
		];
	};
}

export default getCodeGenerators;
