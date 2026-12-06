<script lang="ts">
/**
 * The accelerometer seen from the side: tilting the robot moves gravity's pull
 * from Z over to X. The gyroscope seen from above: the reading is how fast the
 * robot turns, and 0 whenever it stands still.
 */
import {
	faArrowsLeftRight,
	faArrowsUpDown,
	faRotate,
} from "@fortawesome/free-solid-svg-icons";
import { ease, Loop, partAt, sum } from "./loop.svelte";
import Readout from "./Readout.svelte";

interface Props {
	kind: "accel" | "gyro";
	playing: boolean;
	/** The step of the explanation that is on screen (0 to 2) */
	step?: number;
	label: string;
}
let { kind, playing, step = $bindable(0), label }: Props = $props();

// svelte-ignore state_referenced_locally
const accel = kind === "accel";
// Rest, first move, opposite move, back to rest.
const PARTS = accel ? [3500, 4000, 4000, 800] : [3500, 4000, 4000, 1500];
const TILT = 30;
const TURN = 180;

const loop = new Loop({
	duration: () => sum(PARTS),
	still: PARTS[0] + PARTS[1] / 2,
	playing: () => playing,
});
const part = $derived(partAt(loop.t, PARTS));

// The accelerometer tilts quickly and then holds, so the numbers can be read.
const tilt = $derived(
	[
		0,
		TILT * ease(part.progress * 2.5),
		TILT - 2 * TILT * ease(part.progress * 2.5),
		-TILT * (1 - ease(part.progress)),
	][part.index],
);
// The gyroscope turns at a steady speed: 180 degrees in 4 seconds.
const turn = $derived(
	[0, TURN * part.progress, TURN * (1 - part.progress), 0][part.index],
);
const rate = $derived(
	[0, TURN / (PARTS[1] / 1000), -TURN / (PARTS[2] / 1000), 0][part.index],
);

const g = (value: number) => `${value.toFixed(2).replace("-0.00", "0.00")} g`;
const x = $derived(Math.sin((tilt * Math.PI) / 180));
const z = $derived(Math.cos((tilt * Math.PI) / 180));

$effect(() => {
	step = [0, 1, 2, accel ? 0 : 2][part.index];
});
</script>

<svg viewBox="0 0 352 140" role="img" aria-label={label} class="sensor-art block w-full">
	{#if accel}
		<!-- Gravity: always straight down, whatever the robot does -->
		<path d="M176 78 V130 M168 122 l8 8 l8 -8" class="thin accent" />
		<text x="188" y="132" class="label">1 g</text>

		<g transform="rotate({tilt} 176 78)">
			<path d="M176 50 H222 M214 44 l8 6 l-8 6" class="thin" />
			<path d="M176 50 V12 M170 20 l6 -8 l6 8" class="thin" />
			<text x="228" y="55" class="label">X</text>
			<text x="184" y="20" class="label">Z</text>
			<rect x="164" y="54" width="24" height="16" rx="4" class="chip line" />
			<rect x="106" y="68" width="140" height="22" rx="8" class="board line" />
		</g>
	{:else}
		{#if rate !== 0}
			<path
				d="M213.3 25.6 A58 58 0 0 1 213.3 114.4 l12 -1 M213.3 114.4 l3 -12"
				class="thin accent"
				transform={rate < 0 ? "translate(352 0) scale(-1 1)" : undefined}
			/>
		{/if}
		<g transform="rotate({turn} 176 70)">
			<rect x="134" y="28" width="84" height="84" rx="16" class="board line" />
			<!-- Its eyes, so you can see which way it faces -->
			<circle cx="158" cy="48" r="9" class="white line" />
			<circle cx="194" cy="48" r="9" class="white line" />
			<rect x="164" y="74" width="24" height="18" rx="4" class="chip line" />
		</g>
	{/if}
</svg>

{#if accel}
	<Readout
		items={[
			{ icon: faArrowsLeftRight, text: `X ${g(x)}`, strong: true },
			{ icon: faArrowsUpDown, text: `Z ${g(z)}`, strong: true },
		]}
	/>
{:else}
	<Readout items={[{ icon: faRotate, text: `Z ${Math.round(rate)} °/s`, strong: true }]} />
{/if}
