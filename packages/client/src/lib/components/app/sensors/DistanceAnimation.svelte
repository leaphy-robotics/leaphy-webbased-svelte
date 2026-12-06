<script lang="ts">
/**
 * A pulse flies from the sensor to a wall and back while a stopwatch runs:
 * sound waves for the ultrasonic sensor (Trig and Echo), a laser dot for the
 * time of flight sensor. The wall moves each round, so a shorter trip visibly
 * means a smaller distance.
 */
import {
	faRulerHorizontal,
	faStopwatch,
} from "@fortawesome/free-solid-svg-icons";
import { Icon } from "$lib/components/ui/icon/index.js";
import { clamp, ease, Loop } from "./loop.svelte";

interface Props {
	kind: "sound" | "light";
	playing: boolean;
	/** The step of the explanation that is on screen (0 to 2) */
	step?: number;
	label: string;
}
let { kind, playing, step = $bindable(0), label }: Props = $props();

// Slow enough to read the step that goes with each part.
const HOLD = 4000;
const MOVE = 900;

const kinds = {
	sound: {
		face: 64, // x of the front of the sensor
		distances: [30, 15, 22],
		pxPerUnit: 7.4,
		pxPerSecond: 45,
		unit: "cm",
		// Sound covers 34.3 cm each millisecond, there and back.
		time: (cm: number) => (cm * 2) / 34.3,
		timeUnit: "ms",
		out: 73,
		back: 115,
	},
	light: {
		face: 58,
		distances: [200, 120, 160],
		pxPerUnit: 1.12,
		pxPerSecond: 55,
		unit: "mm",
		// Light covers 299.8 mm each nanosecond.
		time: (mm: number) => (mm * 2) / 299.8,
		timeUnit: "ns",
		out: 88,
		back: 104,
	},
};
// svelte-ignore state_referenced_locally
const config = kinds[kind];

const distanceAt = (cycle: number) =>
	config.distances[cycle % config.distances.length];
const wallAt = (cycle: number) =>
	config.face + distanceAt(cycle) * config.pxPerUnit;
const tripAt = (cycle: number) =>
	((wallAt(cycle) - config.face) / config.pxPerSecond) * 1000;

const loop = new Loop({
	duration: (cycle) => tripAt(cycle) * 2 + HOLD + MOVE,
	still: tripAt(0) * 2 + 1,
	playing: () => playing,
});

const trip = $derived(tripAt(loop.cycle));
const distance = $derived(distanceAt(loop.cycle));
const phase = $derived(
	loop.t < trip
		? "out"
		: loop.t < trip * 2
			? "back"
			: loop.t < trip * 2 + HOLD
				? "result"
				: "move",
);

const wall = $derived(
	phase === "move"
		? wallAt(loop.cycle) +
				(wallAt(loop.cycle + 1) - wallAt(loop.cycle)) *
					ease((loop.t - trip * 2 - HOLD) / MOVE)
		: wallAt(loop.cycle),
);
const head = $derived(
	phase === "out"
		? config.face + (wall - config.face) * (loop.t / trip)
		: wall - (wall - config.face) * ((loop.t - trip) / trip),
);
const elapsed = $derived(
	phase === "move" ? 0 : config.time(distance) * clamp(loop.t / (trip * 2)),
);

$effect(() => {
	step = { out: 0, back: 1, result: 2, move: 0 }[phase];
});

// Three wave fronts, the leading one first. Each flies the whole way: out until
// it hits the wall, back until it reaches Echo, also after the first has landed.
const fronts = [0, 11, 22];
const waves = $derived(
	phase === "move"
		? []
		: fronts
				.flatMap((offset, index) => {
					const span = wall - config.face;
					return [
						{
							x: config.face + span * (loop.t / trip) - offset,
							y: config.out,
							direction: 1,
							index,
						},
						{
							x: wall - span * (loop.t / trip - 1) + offset,
							y: config.back,
							direction: -1,
							index,
						},
					];
				})
				.filter((wave) => wave.x > config.face + 2 && wave.x < wall - 2),
);
// The measured distance is drawn between the two lanes.
const middle = (config.out + config.back) / 2;
</script>

<svg viewBox={kind === "sound" ? "0 16 352 156" : "0 28 352 132"} role="img" aria-label={label} class="block w-full">
	<!-- The thing in front of the sensor -->
	<rect x={wall} y="48" width="16" height="92" rx="6" class="wall line" />

	{#if kind === "sound"}
		<rect x="26" y="50" width="16" height="88" rx="5" class="board line" />
		<rect x="40" y="58" width="24" height="30" rx="6" class="white line" />
		<rect x="40" y="100" width="24" height="30" rx="6" class="white line" />
		<text x="26" y="40" class="pin">Trig</text>
		<text x="26" y="158" class="pin">Echo</text>
	{:else}
		<rect x="26" y="66" width="16" height="60" rx="5" class="board line" />
		<rect x="40" y="78" width="18" height="36" rx="5" class="chip line" />
	{/if}

	{#if kind === "sound"}
		{#each waves as wave}
			<path
				d="M{wave.x} {wave.y - 12 + wave.index * 2} q{wave.direction * 7} {12 - wave.index * 2} 0 {24 - wave.index * 4}"
				class="wave"
				class:returning={wave.direction < 0}
				opacity={1 - wave.index * 0.3}
			/>
		{/each}
	{:else if phase === "out" || phase === "back"}
		{@const returning = phase === "back"}
		{@const y = returning ? config.back : config.out}
		<line x1={returning ? wall : config.face} y1={y} x2={head} y2={y} class="beam" class:returning />
		<circle cx={head} cy={y} r="5" class="photon" class:returning />
	{/if}

	{#if phase === "result"}
		<path
			d="M{config.face + 8} {middle - 6} v12 M{wall - 8} {middle - 6} v12 M{config.face + 8} {middle} H{wall - 8}"
			class="measure"
		/>
	{/if}
</svg>

<div class="flex items-center justify-between gap-4 border-t border-line px-4 py-3 text-sm font-medium tabular-nums">
	<span class="flex items-center gap-2 text-muted-foreground">
		<Icon icon={faStopwatch} class="size-4" />
		{elapsed.toFixed(2)} {config.timeUnit}
	</span>
	<span class="flex items-center gap-2 text-base font-semibold" class:text-muted-foreground={phase !== "result"}>
		<Icon icon={faRulerHorizontal} class="size-4" />
		{phase === "result" ? distance : "?"} {config.unit}
	</span>
</div>

<style>
	.line {
		stroke: var(--ink);
		stroke-width: 4;
		stroke-linejoin: round;
	}
	.white {
		fill: #fff;
	}
	.board {
		fill: var(--dominant);
	}
	.chip {
		fill: #1f3642;
	}
	.wall {
		fill: var(--raised);
	}
	.pin {
		font-size: 13px;
		font-weight: 600;
		fill: var(--muted-ink);
	}
	.wave,
	.beam,
	.measure {
		fill: none;
		stroke: var(--dominant);
		stroke-width: 4;
		stroke-linecap: round;
	}
	.beam {
		opacity: 0.35;
	}
	.photon {
		fill: var(--dominant);
	}
	.wave.returning,
	.beam.returning {
		stroke: var(--brand-accent);
	}
	.photon.returning {
		fill: var(--brand-accent);
	}
	.measure {
		stroke: var(--ink);
		stroke-width: 3;
	}
</style>
