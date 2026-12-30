import type { Board } from "@leaphy-robotics/compiler/core";

const ATMEGA328P = {
	toolchain: "avr",
	chip: "atmega328p",
	chipHeader: "iom328p.h",
	architecture: "avr5",
	flashSegments: 1,
	dataStart: "0x800100",
	ram: 2048,
} as const;

const AVR_DEFINES = ["F_CPU=16000000L", "ARDUINO=10808", "ARDUINO_ARCH_AVR"];
const ATMEGA328P_DEFINES = [
	"__AVR_ATmega328P__",
	"__AVR_DEVICE_NAME__=atmega328p",
	...AVR_DEFINES,
];

/** By FQBN. The assets are built for these as well, so rebuild them after a change. */
export const BOARDS: Record<string, Board> = {
	"arduino:avr:nano": {
		...ATMEGA328P,
		variant: "eightanaloginputs",
		defines: [...ATMEGA328P_DEFINES, "ARDUINO_AVR_NANO"],
		flash: 30720,
	},
	"arduino:avr:uno": {
		...ATMEGA328P,
		variant: "standard",
		defines: [...ATMEGA328P_DEFINES, "ARDUINO_AVR_UNO"],
		flash: 32256,
	},
	"arduino:avr:mega": {
		toolchain: "avr",
		chip: "atmega2560",
		chipHeader: "iomxx0_1.h",
		architecture: "avr6",
		flashSegments: 4,
		dataStart: "0x800200",
		variant: "mega",
		defines: [
			"__AVR_ATmega2560__",
			"__AVR_DEVICE_NAME__=atmega2560",
			...AVR_DEFINES,
			"ARDUINO_AVR_MEGA2560",
		],
		flash: 253952,
		ram: 8192,
	},
	"arduino:esp32:nano_nora": {
		toolchain: "xtensa",
		memoryType: "qio_opi",
		variant: "arduino_nano_nora",
		// The rest comes from the SDK, see the flags in the manifest
		defines: [
			"ARDUINO_NANO_ESP32",
			"BOARD_HAS_PIN_REMAP",
			"BOARD_HAS_PSRAM",
			'USB_MANUFACTURER="Arduino"',
			'USB_PRODUCT="NanoESP32"',
			"ARDUINO_USB_CDC_ON_BOOT=1",
			"ARDUINO_USB_DFU_ON_BOOT=1",
			"ARDUINO_USB_MODE=0",
			"ARDUINO_USB_MSC_ON_BOOT=0",
			"ARDUINO_RUNNING_CORE=1",
			"ARDUINO_EVENT_RUNNING_CORE=1",
			"ARDUINO_ARCH_ESP32",
			"F_CPU=240000000L",
			"ARDUINO=10812",
			'ARDUINO_BOARD="Arduino Nano ESP32"',
			'ARDUINO_VARIANT="arduino_nano_nora"',
			"ARDUINO_PARTITION_default",
			"ESP32=ESP32",
			"CORE_DEBUG_LEVEL=0",
		],
		// The app partition in app3M_fat9M_fact512k_16MB.csv
		flash: 3145728,
		ram: 327680,
	},
};
