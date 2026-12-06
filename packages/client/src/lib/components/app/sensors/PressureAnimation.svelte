<script lang="ts">
/**
 * The air pressure sensor is carried up a mountain: the column of air pressing
 * down on it gets shorter, and the reading drops.
 */
import { faGaugeHigh, faMountain } from "@fortawesome/free-solid-svg-icons";
import { ease, Loop, partAt, sum } from "./loop.svelte";
import Readout from "./Readout.svelte";

interface Props {
	playing: boolean;
	/** The step of the explanation that is on screen (0 to 2) */
	step?: number;
	label: string;
}
let { playing, step = $bindable(0), label }: Props = $props();

// At the foot, climbing, at the top, back down.
const PARTS = [3500, 4000, 4000, 1000];
const SEA_LEVEL = 1013; // hPa
const TOP = 1000; // metres, where the air presses about 114 hPa less

const loop = new Loop({
	duration: () => sum(PARTS),
	still: PARTS[0] + PARTS[1] + 1,
	playing: () => playing,
});
const part = $derived(partAt(loop.t, PARTS));
const climbed = $derived(
	[0, ease(part.progress), 1, 1 - ease(part.progress)][part.index],
);

// The walk: along the foot, up the slope, onto the top.
const route = [
	[60, 128],
	[110, 128],
	[250, 52],
	[272, 52],
];
const lengths = route
	.slice(1)
	.map(([x, y], index) => Math.hypot(x - route[index][0], y - route[index][1]));
const at = $derived.by(() => {
	let distance = climbed * sum(lengths);
	let leg = 0;
	while (leg < lengths.length - 1 && distance > lengths[leg]) {
		distance -= lengths[leg];
		leg++;
	}
	const k = distance / lengths[leg];
	return {
		x: route[leg][0] + (route[leg + 1][0] - route[leg][0]) * k,
		y: route[leg][1] + (route[leg + 1][1] - route[leg][1]) * k,
	};
});
// Height is what counts, not how far it has walked.
const height = $derived((128 - at.y) / (128 - 52));

// Air: thick near the ground, thin higher up.
const air = [2, 3, 5, 7, 9].flatMap((count, row) =>
	Array.from({ length: count }, (_, index) => [
		((index + 0.5) * 300) / count + (row % 2) * 9,
		14 + row * 24,
	]),
);

$effect(() => {
	step = [0, 1, 2, 0][part.index];
});
</script>

<svg viewBox="0 0 352 140" role="img" aria-label={label} class="sensor-art block w-full">
	{#each air as [x, y]}
		<circle cx={x} cy={y} r="2.5" fill="var(--muted-ink)" opacity="0.45" />
	{/each}

	<!-- All the air above the sensor, pressing down -->
	<rect x={at.x - 14} y="-4" width="28" height={at.y - 16} class="board" opacity="0.2" />
	<path d="M{at.x} {at.y - 48} v20 m-7 -8 l7 8 l7 -8" class="thin dominant" stroke-width="4" />

	<path d="M-4 128 H110 L250 52 H356 V146 H-4 Z" class="ground line" />
	<rect x={at.x - 14} y={at.y - 20} width="28" height="18" rx="5" class="board line" />
</svg>

<Readout
	items={[
		{ icon: faMountain, text: `${Math.round(height * TOP)} m` },
		{ icon: faGaugeHigh, text: `${Math.round(SEA_LEVEL - 114 * height)} hPa`, strong: true },
	]}
/>
