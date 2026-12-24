import { type Block, type BlockSvg, ContextMenuRegistry } from "blockly";
import type { Component } from "svelte";
import { get } from "svelte/store";
import { _ } from "svelte-i18n";
import BluetoothAnimation from "$components/app/explainers/BluetoothAnimation.svelte";
import ClimateAnimation from "$components/app/explainers/ClimateAnimation.svelte";
import ColorAnimation from "$components/app/explainers/ColorAnimation.svelte";
import DistanceAnimation from "$components/app/explainers/DistanceAnimation.svelte";
import GasAnimation from "$components/app/explainers/GasAnimation.svelte";
import GestureAnimation from "$components/app/explainers/GestureAnimation.svelte";
import I2CAnimation from "$components/app/explainers/I2CAnimation.svelte";
import IfAnimation from "$components/app/explainers/IfAnimation.svelte";
import LineAnimation from "$components/app/explainers/LineAnimation.svelte";
import ListAnimation from "$components/app/explainers/ListAnimation.svelte";
import LoopAnimation from "$components/app/explainers/LoopAnimation.svelte";
import MeshAnimation from "$components/app/explainers/MeshAnimation.svelte";
import MotionAnimation from "$components/app/explainers/MotionAnimation.svelte";
import PressureAnimation from "$components/app/explainers/PressureAnimation.svelte";
import PwmAnimation from "$components/app/explainers/PwmAnimation.svelte";
import SignalAnimation from "$components/app/explainers/SignalAnimation.svelte";
import VariableAnimation from "$components/app/explainers/VariableAnimation.svelte";
import WaitAnimation from "$components/app/explainers/WaitAnimation.svelte";
import HowItWorks from "$state/howItWorks.svelte";

/** An animated explanation of how a sensor gets its reading. */
export interface Explainer {
	/** Translation key of the heading, also the animation's accessible name */
	title: string;
	component: Component<any, any, "step">;
	props?: Record<string, unknown>;
	/** Translation keys of the three steps the animation walks through */
	steps: string[];
}

const steps = (name: string, prefix = "SENSOR") =>
	[1, 2, 3].map((n) => `${prefix}_${name}_${n}`);

/** An explanation of a programming idea, such as a loop or a variable. */
function concept(
	name: string,
	component: Explainer["component"],
	props: Record<string, unknown> = {},
	texts: string[] = steps(name, "CONCEPT"),
): Explainer {
	return { title: `CONCEPT_${name}_TITLE`, component, props, steps: texts };
}
/** The name on a block's variable, list or signal field, as the student wrote it. */
const nameOf = (block: Block, field: string) =>
	block.getField(field)?.getText() || undefined;

/** A block's explanation, or a function for blocks whose fields decide what they read. */
type Entry = Explainer | ((block: Block) => Explainer | undefined);

const line: Explainer = {
	title: "SENSOR_LINE_TITLE",
	component: LineAnimation,
	steps: steps("LINE"),
};

/** Sensors and pins, by block type. To add one, draw its animation and list it here. */
const sensors: Record<string, Entry> = {
	leaphy_sonar_read: {
		title: "SENSOR_SONAR_TITLE",
		component: DistanceAnimation,
		props: { kind: "sound" },
		steps: steps("SONAR"),
	},
	leaphy_tof_get_distance: {
		title: "SENSOR_TOF_TITLE",
		component: DistanceAnimation,
		props: { kind: "light" },
		steps: steps("TOF"),
	},
	leaphy_rgb_color: {
		title: "SENSOR_RGB_TITLE",
		component: ColorAnimation,
		steps: steps("RGB"),
	},
	leaphy_read_gyroscope: {
		title: "SENSOR_GYRO_TITLE",
		component: MotionAnimation,
		props: { kind: "gyro" },
		steps: steps("GYRO"),
	},
	leaphy_read_accelerometer: {
		title: "SENSOR_ACCEL_TITLE",
		component: MotionAnimation,
		props: { kind: "accel" },
		steps: steps("ACCEL"),
	},
	// Only its line sensors: the knob, light sensors and buttons read differently.
	leaphy_spark_read: (block) =>
		block.getFieldValue("SPARK_SENSOR")?.endsWith("line_sensor")
			? line
			: undefined,
	leaphy_i2c_gesture: {
		title: "SENSOR_GESTURE_TITLE",
		component: GestureAnimation,
		steps: steps("GESTURE"),
	},
	i2c_use_channel: {
		title: "SENSOR_I2C_TITLE",
		component: I2CAnimation,
		steps: steps("I2C"),
	},
	digital_read: {
		title: "SENSOR_DIGITAL_TITLE",
		component: SignalAnimation,
		props: { kind: "digital" },
		steps: steps("DIGITAL"),
	},
	digital_read_pullup: {
		title: "SENSOR_PULLUP_TITLE",
		component: SignalAnimation,
		props: { kind: "pullup" },
		steps: steps("PULLUP"),
	},
	analog_read: {
		title: "SENSOR_ANALOG_TITLE",
		component: SignalAnimation,
		props: { kind: "analog" },
		steps: steps("ANALOG"),
	},
	leaphy_dht22_read_humidity: {
		title: "SENSOR_HUMIDITY_TITLE",
		component: ClimateAnimation,
		props: { kind: "humidity" },
		steps: steps("HUMIDITY"),
	},
	leaphy_dht22_read_temperature: {
		title: "SENSOR_TEMPERATURE_TITLE",
		component: ClimateAnimation,
		props: { kind: "temperature" },
		steps: steps("TEMPERATURE"),
	},
	leaphy_get_air_pressure: {
		title: "SENSOR_PRESSURE_TITLE",
		component: PressureAnimation,
		steps: steps("PRESSURE"),
	},
	leaphy_io_analogwrite: {
		title: "SENSOR_PWM_TITLE",
		component: PwmAnimation,
		steps: steps("PWM"),
	},
	leaphy_gas_sensor: (block) => ({
		title: "SENSOR_GAS_TITLE",
		component: GasAnimation,
		// The raw readings have no unit of their own, so they show the TVOC one.
		props: { gas: block.getFieldValue("GAS") === "eCO2" ? "eCO2" : "TVOC" },
		steps: steps("GAS"),
	}),
};

/** Programming ideas and ways of talking to other devices, by block type. */
const concepts: Record<string, Entry> = {
	controls_repeat_ext: concept("LOOP_TIMES", LoopAnimation, { kind: "times" }),
	controls_repeat_forever: concept("LOOP_FOREVER", LoopAnimation, {
		kind: "forever",
	}),
	controls_whileUntil: (block) =>
		block.getFieldValue("MODE") === "UNTIL"
			? concept("LOOP_UNTIL", LoopAnimation, { kind: "until" })
			: concept("LOOP_WHILE", LoopAnimation, { kind: "while" }),
	controls_for: (block) =>
		concept("LOOP_COUNT", LoopAnimation, {
			kind: "count",
			name: nameOf(block, "VAR"),
		}),
	controls_if: (block) => {
		const hasElse = !!block.getInput("ELSE");
		return concept("IF", IfAnimation, { hasElse }, [
			"CONCEPT_IF_1",
			"CONCEPT_IF_2",
			hasElse ? "CONCEPT_IF_ELSE_3" : "CONCEPT_IF_3",
		]);
	},
	time_delay: concept("WAIT", WaitAnimation),

	...Object.fromEntries(
		[
			["variables_set", "SET"],
			["math_change", "CHANGE"],
			["variables_get", "GET"],
		].map(([type, name]) => [
			type,
			(block: Block) =>
				concept(
					`VAR_${name}`,
					VariableAnimation,
					{ kind: name.toLowerCase(), name: nameOf(block, "VAR") },
					["CONCEPT_VAR_1", `CONCEPT_VAR_${name}_2`, `CONCEPT_VAR_${name}_3`],
				),
		]),
	),
	...Object.fromEntries(
		["ADD", "INSERT", "DELETE", "REPLACE", "GET"].map((name) => [
			`lists_${name.toLowerCase()}`,
			(block: Block) =>
				concept(
					`LIST_${name}`,
					ListAnimation,
					{ kind: name.toLowerCase(), name: nameOf(block, "LIST") },
					[
						"CONCEPT_LIST_1",
						`CONCEPT_LIST_${name}_2`,
						`CONCEPT_LIST_${name}_3`,
					],
				),
		]),
	),

	mesh_setup: concept("MESH_SETUP", MeshAnimation, { kind: "setup" }),
	mesh_update: concept("MESH_UPDATE", MeshAnimation, { kind: "update" }),
	mesh_broadcast_signal: concept("MESH_BROADCAST", MeshAnimation, {
		kind: "broadcast",
	}),
	mesh_call_signal: concept("MESH_SEND", MeshAnimation, { kind: "send" }),
	mesh_on_signal: concept("MESH_RECEIVE", MeshAnimation, { kind: "receive" }),

	ble_setup: (block) =>
		concept("BLE_SETUP", BluetoothAnimation, {
			kind: "setup",
			name: block.getFieldValue("NAME") || undefined,
		}),
	ble_update: concept("BLE_UPDATE", BluetoothAnimation, { kind: "update" }),
	ble_is_pressed: (block) =>
		concept("BLE_PRESSED", BluetoothAnimation, {
			kind: "pressed",
			key: nameOf(block, "KEY"),
		}),
};

export const explainers: Record<string, Entry> = { ...sensors, ...concepts };

/** Whether a block's explanation is about a programming idea, not a sensor. */
export const isConcept = (type: string) => type in concepts;

/** The explanation of this very block, if it has one. */
export function explainerOf(block: Block): Explainer | undefined {
	const entry = explainers[block.type];
	return typeof entry === "function" ? entry(block) : entry;
}

/**
 * The explanation for a block, or for the first sensor plugged into it. Only
 * sensors count there: a number block isn't about the variable it happens to use.
 */
export function findExplainer(block: BlockSvg): Explainer | undefined {
	const after = new Set(block.getNextBlock()?.getDescendants(false));
	for (const child of block.getDescendants(true)) {
		if (after.has(child)) continue;
		// An I2C channel block around a sensor explains the sensor, not the switch.
		if (child !== block && child.type === "i2c_use_channel") continue;

		if (child !== block && !(child.type in sensors)) continue;

		const explainer = explainerOf(child);
		if (explainer) return explainer;
	}
}

export const explainSensorOption: ContextMenuRegistry.RegistryItem = {
	id: "explain_sensor",
	scopeType: ContextMenuRegistry.ScopeType.BLOCK,
	displayText: () => get(_)("SENSOR_HOW_IT_WORKS"),
	weight: -0.5,
	preconditionFn(scope) {
		return explainerOf(scope.block) ? "enabled" : "hidden";
	},
	callback(scope) {
		HowItWorks.show(scope.block);
	},
};
