import { type Block, type BlockSvg, ContextMenuRegistry } from "blockly";
import type { Component } from "svelte";
import { get } from "svelte/store";
import { _ } from "svelte-i18n";
import ClimateAnimation from "$components/app/sensors/ClimateAnimation.svelte";
import ColorAnimation from "$components/app/sensors/ColorAnimation.svelte";
import DistanceAnimation from "$components/app/sensors/DistanceAnimation.svelte";
import GasAnimation from "$components/app/sensors/GasAnimation.svelte";
import GestureAnimation from "$components/app/sensors/GestureAnimation.svelte";
import I2CAnimation from "$components/app/sensors/I2CAnimation.svelte";
import LineAnimation from "$components/app/sensors/LineAnimation.svelte";
import MotionAnimation from "$components/app/sensors/MotionAnimation.svelte";
import PressureAnimation from "$components/app/sensors/PressureAnimation.svelte";
import PwmAnimation from "$components/app/sensors/PwmAnimation.svelte";
import SignalAnimation from "$components/app/sensors/SignalAnimation.svelte";
import AIState from "$state/ai.svelte";

/** An animated explanation of how a sensor gets its reading. */
export interface Explainer {
	/** Translation key of the heading, also the animation's accessible name */
	title: string;
	component: Component<any, any, "step">;
	props?: Record<string, unknown>;
	/** Translation keys of the three steps the animation walks through */
	steps: string[];
}

const steps = (name: string) => [1, 2, 3].map((n) => `SENSOR_${name}_${n}`);

/** A block's explanation, or a function for blocks whose fields decide what they read. */
type Entry = Explainer | ((block: Block) => Explainer | undefined);

const line: Explainer = {
	title: "SENSOR_LINE_TITLE",
	component: LineAnimation,
	steps: steps("LINE"),
};

/** Explanations by block type. To add a sensor, draw its animation and list it here. */
export const explainers: Record<string, Entry> = {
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

/** The explanation of this very block, if it has one. */
function explainerOf(block: Block): Explainer | undefined {
	const entry = explainers[block.type];
	return typeof entry === "function" ? entry(block) : entry;
}

/** The explanation for a block, or for the first sensor plugged into it. */
export function findExplainer(block: BlockSvg): Explainer | undefined {
	const after = new Set(block.getNextBlock()?.getDescendants(false));
	for (const child of block.getDescendants(true)) {
		if (after.has(child)) continue;
		// An I2C channel block around a sensor explains the sensor, not the switch.
		if (child !== block && child.type === "i2c_use_channel") continue;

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
		AIState.showSensor(scope.block);
	},
};
