<script lang="ts">
/**
 * A loop block with two blocks inside (lamp on, lamp off) and a marker that
 * shows where the robot is: down through the blocks, back to the top, and, for
 * every kind but "forever", out to the block underneath when the loop is done.
 */
import {
	faCheck,
	faInfinity,
	faRotate,
	faXmark,
} from "@fortawesome/free-solid-svg-icons";
import { _ } from "svelte-i18n";
import Block from "./Block.svelte";
import { CROSS, ease, Loop, lerp, partAt, sum, TICK } from "./loop.svelte";
import Readout from "./Readout.svelte";

interface Props {
	/** times: repeat N times. count: count with a variable. while/until: repeat on a question. */
	kind: "times" | "forever" | "while" | "until" | "count";
	/** The counter variable of a "count with" block */
	name?: string;
	playing: boolean;
	/** The step of the explanation that is on screen (0 to 2) */
	step?: number;
	label: string;
}
let { kind, name = "i", playing, step = $bindable(0), label }: Props = $props();

interface Stop {
	at: "head" | "on" | "off" | "next";
	ms: number;
	round: number;
	step: number;
	/** Whether the loop goes round again */
	again: boolean;
}
// The middle of each block the marker can point at.
const Y = { head: 22, on: 46, off: 70, next: 110 };

// svelte-ignore state_referenced_locally
const forever = kind === "forever";
// svelte-ignore state_referenced_locally
const question = kind === "while" || kind === "until";
const ROUNDS = question ? 2 : 3;

const stops: Stop[] = [];
for (let round = 1; round <= ROUNDS; round++) {
	const at = {
		round,
		again: true,
		step: forever ? round - 1 : Math.min(round - 1, 1),
	};
	stops.push({ at: "head", ms: 1000, ...at });
	stops.push({ at: "on", ms: 1300, ...at });
	stops.push({ at: "off", ms: 1300, ...at });
}
if (!forever) {
	const done = { round: ROUNDS + 1, again: false, step: 2 };
	stops.push({ at: "head", ms: 1500, ...done });
	stops.push({ at: "next", ms: 3000, ...done });
}
const lengths = stops.map((stop) => stop.ms);

const loop = new Loop({
	duration: () => sum(lengths),
	still: sum(lengths) - 1,
	playing: () => playing,
});
const part = $derived(partAt(loop.t, lengths));
const stop = $derived(stops[part.index]);
// A forever loop comes back up from its last block; the others start fresh at the top.
const from = $derived(
	stops[part.index - 1] ?? (forever ? stops[stops.length - 1] : stops[0]),
);
const y = $derived(lerp(Y[from.at], Y[stop.at], ease(part.elapsed / 350)));

// The answer to the question in a while or until block, once it has been checked.
const checked = $derived(stop.at !== "head" || part.elapsed > 400);
const yes = $derived(stop.again === (kind === "while"));
const round = $derived(forever ? loop.cycle * ROUNDS + stop.round : stop.round);
const counter = $derived(
	kind === "count"
		? `${name} = ${round}`
		: `${Math.min(round, ROUNDS)} / ${ROUNDS}`,
);

$effect(() => {
	step = stop.step;
});
</script>

<svg viewBox="0 -6 352 144" role="img" aria-label={label} class="sensor-art block w-full">
	<Block shape="loop" x={70} y={10} explained />
	{#if forever}
		<text x="102" y="29" class="on-block" style:font-size="22px">∞</text>
	{:else if question}
		<rect x="102" y="13" width="40" height="18" rx="9" class="white" />
		{#if checked}
			<path d={yes ? TICK : CROSS} transform="translate(122 22) scale(0.9)" class="mark" stroke="#1f3642" />
		{:else}
			<text x="122" y="27" class="small">?</text>
		{/if}
	{:else}
		<text x="102" y="27" class="on-block">{counter}</text>
	{/if}

	<Block shape="stack" x={78} y={34} />
	<circle cx="114" cy="46" r="5" class="dot-on" />
	<rect x="126" y="43" width="38" height="6" rx="3" class="placeholder" />
	<Block shape="stack" x={78} y={58} />
	<circle cx="114" cy="70" r="4.5" class="dot-off" />
	<rect x="126" y="67" width="38" height="6" rx="3" class="placeholder" />

	<!-- The block underneath: a forever loop never gets to it -->
	<g opacity={forever ? 0.35 : 1}>
		<Block shape="stack" x={70} y={98} />
		<rect x="106" y="107" width="46" height="6" rx="3" class="placeholder" />
	</g>

	<path d="M0 -8 L13 0 L0 8 Z" transform="translate(48 {y})" class="playhead" />

	<circle cx="292" cy="66" r="21" class="lamp" />
	{#if stop.at === "on"}
		<circle cx="292" cy="66" r="19.5" class="glow" />
	{/if}
</svg>

{#if forever}
	<Readout items={[{ icon: faInfinity, text: String(round), strong: true }]} />
{:else if question}
	<Readout
		items={[
			checked
				? { icon: yes ? faCheck : faXmark, text: $_(yes ? "CONCEPT_YES" : "CONCEPT_NO"), strong: true }
				: { icon: faRotate, text: "?", strong: true, muted: true },
		]}
	/>
{:else}
	<Readout items={[{ icon: faRotate, text: counter, strong: true }]} />
{/if}
