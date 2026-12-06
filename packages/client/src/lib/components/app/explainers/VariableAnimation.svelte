<script lang="ts">
/**
 * A variable as a box with its name on the front. Set drops a new value in and
 * the old one is gone; change adds to what is inside; get hands out a copy and
 * leaves the value where it is.
 */
import { faBoxOpen } from "@fortawesome/free-solid-svg-icons";
import Block from "./Block.svelte";
import { ease, Loop, lerp, partAt, sum } from "./loop.svelte";
import Readout from "./Readout.svelte";

interface Props {
	kind: "set" | "change" | "get";
	/** The name the student gave the variable */
	name?: string;
	playing: boolean;
	/** The step of the explanation that is on screen (0 to 2) */
	step?: number;
	label: string;
}
let { kind, name = "x", playing, step = $bindable(0), label }: Props = $props();

// The box as it is, the block does its thing, the result.
const PARTS = [3500, 3500, 3500];
const sets = [5, 12, 3, 8];

const loop = new Loop({
	duration: () => sum(PARTS),
	still: PARTS[0] + PARTS[1] + 1,
	playing: () => playing,
});
const part = $derived(partAt(loop.t, PARTS));
/** How far the value that moves has got, from 0 to 1 */
const moved = $derived([0, ease(part.elapsed / 1500), 1][part.index]);

const before = $derived(
	kind === "set"
		? sets[loop.cycle % sets.length]
		: kind === "change"
			? loop.cycle
			: 7,
);
const after = $derived(
	kind === "set"
		? sets[(loop.cycle + 1) % sets.length]
		: kind === "change"
			? before + 1
			: before,
);
const inside = $derived(moved < 1 ? before : after);
const short = $derived(name.length > 9 ? `${name.slice(0, 8)}…` : name);

$effect(() => {
	step = part.index;
});
</script>

<svg viewBox="0 0 352 150" role="img" aria-label={label} class="sensor-art block w-full">
	{#if kind === "get"}
		<!-- A block that wants to know the value -->
		<Block shape="use" x={24} y={16} />
		<rect x="38" y="25" width="18" height="6" rx="3" class="placeholder" />
		<g opacity="0.3"><Block shape="value" x={62} y={18} /></g>
	{/if}

	<rect x="126" y="62" width="100" height="72" rx="8" class="white line" />
	<text x="176" y="96" class="value" style:font-size="24px">{inside}</text>
	<rect x="138" y="108" width="76" height="20" rx="6" class="board" />
	<text x="176" y="122" class="on-block" text-anchor="middle">{short}</text>

	{#if part.index === 1 && kind !== "get" && moved < 1}
		<!-- The new value, or the amount to add, on its way in -->
		<g transform="translate(176 {lerp(18, 84, moved)})">
			<Block shape="value" x={-22} y={-14} scale={0.7} explained />
			<text y="6" class="on-block" text-anchor="middle" style:font-size="16px">
				{kind === "set" ? after : "+1"}
			</text>
		</g>
	{:else if kind === "get" && part.index > 0}
		<!-- A copy on its way out; the box keeps the original -->
		<g transform="translate({lerp(176, 78, moved)} {lerp(88, 28, moved)})">
			<Block shape="value" x={-16} y={-10} explained />
			<text y="5" class="on-block" text-anchor="middle">{before}</text>
		</g>
	{/if}
</svg>

<Readout items={[{ icon: faBoxOpen, text: `${short} = ${inside}`, strong: true }]} />
