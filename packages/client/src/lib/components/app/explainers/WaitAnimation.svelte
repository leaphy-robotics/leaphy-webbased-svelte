<script lang="ts">
/**
 * Lamp on, wait, lamp off. First without the wait counting: the marker races
 * between on and off and the lamp is a blur. Then with it: the marker parks on
 * the wait block for three real seconds while the lamp stays on.
 */
import { faStopwatch } from "@fortawesome/free-solid-svg-icons";
import Block from "./Block.svelte";
import { ease, Loop, lerp, partAt, sum } from "./loop.svelte";
import Readout from "./Readout.svelte";

interface Props {
	playing: boolean;
	/** The step of the explanation that is on screen (0 to 2) */
	step?: number;
	label: string;
}
let { playing, step = $bindable(0), label }: Props = $props();

const WAIT = 3000; // ms, in real time
// Racing without a wait, lamp on, waiting, lamp off.
const PARTS = [3500, 600, WAIT, 3500];
// The middle of each of the three blocks.
const ON = 36;
const PAUSE = 60;
const OFF = 84;

const loop = new Loop({
	duration: () => sum(PARTS),
	still: PARTS[0] + PARTS[1] + WAIT * 0.6,
	playing: () => playing,
});
const part = $derived(partAt(loop.t, PARTS));
const racing = $derived(part.index === 0);

const y = $derived(
	[
		Math.floor(part.elapsed / 150) % 2 ? OFF : ON,
		ON,
		lerp(ON, PAUSE, ease(part.elapsed / 300)),
		lerp(PAUSE, OFF, ease(part.elapsed / 300)),
	][part.index],
);
const waited = $derived([0, 0, part.elapsed, WAIT][part.index]);
// Racing on and off looks like a lamp at half brightness.
const brightness = $derived([0.5, 1, 1, 0][part.index]);

$effect(() => {
	step = [0, 1, 1, 2][part.index];
});
</script>

<svg viewBox="0 0 352 120" role="img" aria-label={label} class="sensor-art block w-full">
	<Block shape="stack" x={70} y={ON - 12} />
	<circle cx="106" cy={ON} r="5" class="dot-on" />
	<rect x="118" y={ON - 3} width="38" height="6" rx="3" class="placeholder" />

	<g opacity={racing ? 0.35 : 1}>
		<Block shape="stack" x={70} y={PAUSE - 12} explained />
		<circle cx="106" cy={PAUSE} r="6" class="mark" stroke="#fff" stroke-width="2.5" />
		<path d="M106 {PAUSE - 3} V{PAUSE} H109" class="mark" stroke="#fff" stroke-width="2.5" />
		<rect x="120" y={PAUSE - 4} width="40" height="8" rx="4" fill="#fff" opacity="0.3" />
		<rect x="120" y={PAUSE - 4} width={(40 * waited) / WAIT} height="8" rx="4" fill="#fff" />
	</g>

	<Block shape="stack" x={70} y={OFF - 12} />
	<circle cx="106" cy={OFF} r="4.5" class="dot-off" />
	<rect x="118" y={OFF - 3} width="38" height="6" rx="3" class="placeholder" />

	<path d="M0 -8 L13 0 L0 8 Z" transform="translate(48 {y})" class="playhead" />

	<circle cx="292" cy="60" r="21" class="lamp" />
	<circle cx="292" cy="60" r="19.5" class="glow" opacity={brightness} />
</svg>

<Readout items={[{ icon: faStopwatch, text: `${Math.round(waited)} ms`, strong: true }]} />
