<script lang="ts">
/**
 * The line sensor looks down at the floor: its infrared light bounces back off
 * a light floor, and is swallowed when the black line slides underneath.
 */
import { faEye } from "@fortawesome/free-solid-svg-icons";
import { _ } from "svelte-i18n";
import { ease, Loop, partAt, sum } from "./loop.svelte";
import Readout from "./Readout.svelte";

interface Props {
	playing: boolean;
	/** The step of the explanation that is on screen (0 to 2) */
	step?: number;
	label: string;
}
let { playing, step = $bindable(0), label }: Props = $props();

// One burst of light flies down and its first dash lands; the burst bounces back
// up; the line slides in; a second burst flies down and is swallowed; the line leaves.
const FLIGHT = 3200; // ms for a dash to get from the sensor to the floor
const PARTS = [FLIGHT, 5100, 1000, 5400, 1000];
const SECOND = PARTS[0] + PARTS[1] + PARTS[2]; // when the second burst leaves
const UNDER = 141; // x of the line when it sits under the sensor
// A burst is three dashes, one behind the other.
const OFFSETS = [0, 14, 28];
const DASH = 10;
const TOP = 44;
const FLOOR = 108;

const loop = new Loop({
	duration: () => sum(PARTS),
	still: SECOND + FLIGHT * 0.7,
	playing: () => playing,
});
const part = $derived(partAt(loop.t, PARTS));

/** Where the line is at a moment of the loop */
function lineAt(t: number) {
	const { index, progress } = partAt(t, PARTS);
	return [
		400,
		400,
		400 + (UNDER - 400) * ease(progress),
		UNDER,
		UNDER + (-80 - UNDER) * ease(progress),
	][index];
}
const lineX = $derived(lineAt(loop.t));
const onLine = $derived(lineX < 205 && lineX > 80);

/**
 * The dashes of a burst that left at `start`. Every dash flies the whole way
 * and only disappears where it lands: in the floor, or back in the sensor.
 */
function burst(start: number, x: number, up: boolean) {
	const flown = ((loop.t - start) / FLIGHT) * (FLOOR - TOP);
	if (flown < 0) return [];
	return OFFSETS.map((offset) => {
		const lead = up ? FLOOR - flown + offset : TOP + flown - offset;
		const [from, to] = up ? [lead, lead + DASH] : [lead - DASH, lead];
		return { x, from: Math.max(from, TOP), to: Math.min(to, FLOOR) };
	}).filter((dash) => dash.to > dash.from);
}
const dashes = $derived([
	...burst(0, 151, false),
	// The light floor sends the first burst back up; the line sends nothing back.
	...burst(FLIGHT, 201, true),
	...burst(SECOND, 151, false),
]);

$effect(() => {
	step = [0, 1, 2, 2, 0][part.index];
});
</script>

<svg viewBox="0 0 352 140" role="img" aria-label={label} class="sensor-art block w-full">
	<rect x="-4" y="110" width="360" height="24" class="white line" />
	<rect x={lineX} y="110" width="70" height="24" class="chip line" />

	{#each dashes as dash}
		<line x1={dash.x} y1={dash.from} x2={dash.x} y2={dash.to} class="bead-outline" />
		<line x1={dash.x} y1={dash.from} x2={dash.x} y2={dash.to} class="bead infrared" />
	{/each}

	<!-- Its infrared LED on the left, the eye that looks for the light on the right -->
	<rect x="140" y="24" width="22" height="18" rx="5" class="white line" />
	<rect x="190" y="24" width="22" height="18" rx="5" class="chip line" />
	<rect x="122" y="10" width="108" height="18" rx="6" class="board line" />
</svg>

<Readout
	items={[
		part.index === 0
			? { icon: faEye, text: "?", strong: true, muted: true }
			: {
					icon: faEye,
					text: $_(onLine ? "SENSOR_LINE_LINE" : "SENSOR_LINE_FLOOR"),
					strong: true,
				},
	]}
/>
