import type { Debugger } from "@leaphy-robotics/leaphy-blocks";

/**
 * How fast the wheels turn, in percent of full speed, from what a motors debugger
 * reported. The right wheel is reported mirrored and robots count speed differently:
 * the servos of the Starling go up to 100, the DC motors of the Original up to 255.
 */
export function motorSpeeds(
	debug: { type: Debugger; values: (number | null)[] } | undefined,
) {
	const max = (debug?.type.type === "motors" && debug.type.max) || 100;
	const percent = (value: number | null | undefined) =>
		Math.round(((value ?? 0) / max) * 100) || 0;

	return {
		left: percent(debug?.values[0]),
		right: percent(-(debug?.values[1] ?? 0)),
	};
}
