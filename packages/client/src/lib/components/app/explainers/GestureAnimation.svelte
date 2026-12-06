<script lang="ts">
/**
 * A hand swipes over the gesture sensor, a different way each round, and the
 * number the block returns for that direction appears.
 */
import {
	faArrowDown,
	faArrowLeft,
	faArrowRight,
	faArrowUp,
	faHand,
} from "@fortawesome/free-solid-svg-icons";
import { ease, Loop, partAt, sum } from "./loop.svelte";
import Readout from "./Readout.svelte";

interface Props {
	playing: boolean;
	/** The step of the explanation that is on screen (0 to 2) */
	step?: number;
	label: string;
}
let { playing, step = $bindable(0), label }: Props = $props();

// Waiting, swiping, the answer.
const PARTS = [3500, 3500, 4000];

// The values Arduino_APDS9960 gives each direction.
const swipes = [
	{ dx: 96, dy: 0, value: 3, icon: faArrowRight },
	{ dx: 0, dy: -40, value: 0, icon: faArrowUp },
	{ dx: -96, dy: 0, value: 2, icon: faArrowLeft },
	{ dx: 0, dy: 40, value: 1, icon: faArrowDown },
];

const loop = new Loop({
	duration: () => sum(PARTS),
	still: PARTS[0] + PARTS[1] + 1,
	playing: () => playing,
});
const part = $derived(partAt(loop.t, PARTS));
const swipe = $derived(swipes[loop.cycle % swipes.length]);

// From one side of the sensor to the other.
const travelled = $derived([-1, -1 + 2 * ease(part.progress), 1][part.index]);
const pulse = $derived((loop.t / 1400) % 1);

$effect(() => {
	step = part.index;
});
</script>

<svg viewBox="0 0 352 160" role="img" aria-label={label} class="sensor-art block w-full">
	<rect x="146" y="60" width="60" height="40" rx="8" class="board line" />
	<rect x="164" y="70" width="24" height="20" rx="5" class="chip line" />
	{#if part.index < 2}
		<circle cx="176" cy="80" r={14 + pulse * 22} class="thin infrared" opacity={1 - pulse} />
	{/if}

	<g transform="translate({176 + swipe.dx * travelled} {88 + swipe.dy * travelled})">
		<ellipse cx="-26" cy="2" rx="8" ry="14" transform="rotate(-30 -26 2)" class="white line" />
		<rect x="-22" y="-36" width="11" height="34" rx="5.5" class="white line" />
		<rect x="-11" y="-44" width="11" height="42" rx="5.5" class="white line" />
		<rect x="0" y="-42" width="11" height="40" rx="5.5" class="white line" />
		<rect x="11" y="-32" width="11" height="30" rx="5.5" class="white line" />
		<rect x="-22" y="-14" width="44" height="40" rx="14" class="white line" />
		<!-- The palm covers where the fingers join it -->
		<rect x="-19" y="-11" width="38" height="12" class="white" />
	</g>
</svg>

<Readout
	items={[
		part.index === 2
			? { icon: swipe.icon, text: String(swipe.value), strong: true }
			: { icon: faHand, text: "?", strong: true, muted: true },
	]}
/>
