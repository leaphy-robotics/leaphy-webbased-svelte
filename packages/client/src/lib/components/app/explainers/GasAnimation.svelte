<script lang="ts">
/**
 * Gas drifts onto the hot plate inside the gas sensor and the reading climbs,
 * in the unit of the gas the block is set to.
 */
import { faWind } from "@fortawesome/free-solid-svg-icons";
import { clamp, ease, Loop, partAt, sum } from "./loop.svelte";
import Readout from "./Readout.svelte";

interface Props {
	/** eCO2 starts at 400 ppm in fresh air; TVOC starts at 0 ppb */
	gas?: "TVOC" | "eCO2";
	playing: boolean;
	/** The step of the explanation that is on screen (0 to 2) */
	step?: number;
	label: string;
}
let { gas = "TVOC", playing, step = $bindable(0), label }: Props = $props();

// Fresh air, gas arrives, lots of gas, it clears.
const PARTS = [3500, 4000, 4000, 800];
const PARTICLES = 10;
const PLATE = 66; // x where the gas lands
const SPEED = 0.05; // px per ms

const loop = new Loop({
	duration: () => sum(PARTS),
	still: PARTS[0] + PARTS[1] + 1,
	playing: () => playing,
});
const part = $derived(partAt(loop.t, PARTS));
const amount = $derived(
	[0, ease(part.progress), 1, 1 - part.progress][part.index],
);

const particles = $derived(
	Array.from({ length: PARTICLES }, (_, index) => ({
		x: 340 - ((loop.t * SPEED + index * 97) % (340 - PLATE)),
		y: 34 + ((index * 37) % 76),
		opacity: clamp(amount * PARTICLES - index),
	})),
);

const reading = $derived(
	gas === "eCO2"
		? `eCO2 ${Math.round(400 + 800 * amount)} ppm`
		: `TVOC ${Math.round(420 * amount)} ppb`,
);

$effect(() => {
	step = [0, 1, 2, 0][part.index];
});
</script>

<svg viewBox="0 0 352 140" role="img" aria-label={label} class="sensor-art block w-full">
	{#each particles as particle}
		<circle
			cx={particle.x}
			cy={particle.y}
			r="5"
			fill="var(--brand-accent)"
			class="line"
			stroke-width="2.5"
			opacity={particle.opacity}
		/>
	{/each}

	<rect x="26" y="26" width="16" height="88" rx="5" class="board line" />
	<rect x="40" y="46" width="28" height="48" rx="6" class="chip line" />
	<!-- The hot plate -->
	<rect x="50" y="58" width="10" height="24" rx="3" fill="var(--danger)" />
</svg>

<Readout items={[{ icon: faWind, text: reading, strong: true }]} />
