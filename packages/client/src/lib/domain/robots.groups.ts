import { RobotType } from "./robots.types";

const L_ARDUINO_NANO_ALL = [RobotType.L_NANO, RobotType.L_NANO_ESP32];
const L_FLITZ_ALL = [RobotType.L_FLITZ_NANO];

const L_ARDUINO_ALL = [
	...L_ARDUINO_NANO_ALL,
	RobotType.L_UNO,
	RobotType.L_MEGA,
];
const ALL = [
	RobotType.L_ORIGINAL,
	RobotType.L_STARLING,
	...L_ARDUINO_ALL,
	...L_FLITZ_ALL,
];
const ALL_BUT_FLITZ = [...ALL, -RobotType.L_FLITZ_NANO];
/** Robots with the help tools (circuit, tutorials) and the help robot */
const HELP_TOOLS = [
	RobotType.L_STARLING,
	RobotType.L_NANO,
	RobotType.L_ORIGINAL,
	...L_FLITZ_ALL,
];
/** Robots with a debugger, which draws a robot that drives */
const DEBUGGER = [RobotType.L_STARLING, RobotType.L_NANO, RobotType.L_ORIGINAL];
/** Robots that extensions can't be added to */
const NOT_EXTENDABLE = [RobotType.L_MICROPYTHON, ...L_FLITZ_ALL];

export default {
	L_ARDUINO_NANO_ALL,
	L_FLITZ_ALL,
	L_ARDUINO_ALL,
	ALL,
	ALL_BUT_FLITZ,
	HELP_TOOLS,
	DEBUGGER,
	NOT_EXTENDABLE,
};
