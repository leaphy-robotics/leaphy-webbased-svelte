<script lang="ts">
/**
 * The DHT22. Humidity: more and more water drifts through the air and the
 * percentage climbs. Temperature: the air warms up, and the electricity
 * through the part inside the sensor flows faster.
 */
import {
	faDroplet,
	faTemperatureHalf,
} from "@fortawesome/free-solid-svg-icons";
import { clamp, ease, Loop, partAt, sum } from "./loop.svelte";
import Readout from "./Readout.svelte";

interface Props {
	kind: "humidity" | "temperature";
	playing: boolean;
	/** The step of the explanation that is on screen (0 to 2) */
	step?: number;
	label: string;
}
let { kind, playing, step = $bindable(0), label }: Props = $props();

// Dry or cold, changing, damp or warm, back again.
const PARTS = [3500, 4000, 4000, 800];

const loop = new Loop({
	duration: () => sum(PARTS),
	still: PARTS[0] + PARTS[1] + 1,
	playing: () => playing,
});
const part = $derived(partAt(loop.t, PARTS));

/** From dry and cold (0) to damp and warm (1) */
const amount = $derived(
	[0, ease(part.progress), 1, 1 - ease(part.progress)][part.index],
);

const drops = [
	[150, 40],
	[210, 90],
	[262, 60],
	[180, 112],
	[236, 30],
	[284, 104],
	[132, 84],
	[196, 54],
	[250, 116],
	[222, 66],
	[166, 74],
	[284, 76],
];
// Four drops in dry air, all twelve when it is damp.
const visible = $derived(4 + 8 * amount);

// Electricity through the part inside: slow when cold, four times faster when warm.
const SLOW = 0.012;
const FAST = 0.048;
const ramp = (k: number) => k ** 3 - k ** 4 / 2; // the area under ease()
const flow = $derived.by(() => {
	const [cold, warming, warm] = PARTS;
	const { index, elapsed, progress } = part;
	if (index === 0) return SLOW * elapsed;
	let total = SLOW * cold;
	if (index === 1)
		return total + SLOW * elapsed + (FAST - SLOW) * warming * ramp(progress);
	total += SLOW * warming + (FAST - SLOW) * warming * ramp(1);
	if (index === 2) return total + FAST * elapsed;
	total += FAST * warm;
	return total + FAST * elapsed - (FAST - SLOW) * PARTS[3] * ramp(progress);
});

$effect(() => {
	step = [0, 1, 2, 0][part.index];
});
</script>

<svg viewBox="0 0 352 140" role="img" aria-label={label} class="sensor-art block w-full">
	<path d="M50 112 V128 M66 112 V128 M82 112 V128" class="thin" />
	<rect x="30" y="22" width="72" height="92" rx="8" class="white line" />

	{#if kind === "humidity"}
		<path d="M44 42 H88 M44 56 H88 M44 70 H88 M44 84 H88" class="thin" />
		{#each drops as [x, y], index}
			<path
				d="M0 -8 C5 -1 6 2 6 4 A6 6 0 1 1 -6 4 C-6 2 -5 -1 0 -8 Z"
				class="board"
				opacity={clamp(visible - index)}
				transform="translate({x} {y + 4 * Math.sin(loop.t / 900 + index)})"
			/>
		{/each}
	{:else}
		<path d="M44 42 H88 M44 56 H88" class="thin" />
		<!-- The part inside, and the electricity running through it -->
		<path d="M40 84 H92" class="thin" opacity="0.3" />
		{#each [0, 18, 36] as offset}
			<circle cx={40 + ((flow + offset) % 54)} cy="84" r="3.5" class="board" />
		{/each}
		<rect x="54" y="76" width="24" height="16" rx="5" class="chip line" />

		<!-- Cold air, then warm air -->
		<g opacity={1 - amount}>
			<path
				d="M220 40 V100 M194 55 L246 85 M194 85 L246 55"
				class="thin dominant"
				stroke-width="5"
			/>
		</g>
		<g opacity={amount}>
			<path
				d="M220 28 V38 M220 102 V112 M178 70 H188 M252 70 H262 M190 40 l7 7 M243 93 l7 7 M250 40 l-7 7 M197 93 l-7 7"
				class="thin"
				stroke-width="4"
			/>
			<circle cx="220" cy="70" r="20" fill="var(--chart-3)" class="line" />
		</g>
	{/if}
</svg>

{#if kind === "humidity"}
	<Readout items={[{ icon: faDroplet, text: `${Math.round(30 + 50 * amount)} %`, strong: true }]} />
{:else}
	<Readout
		items={[{ icon: faTemperatureHalf, text: `${Math.round(4 + 24 * amount)} °C`, strong: true }]}
	/>
{/if}
