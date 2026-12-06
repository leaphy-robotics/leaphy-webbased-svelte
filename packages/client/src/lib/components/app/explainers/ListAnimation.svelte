<script lang="ts">
/**
 * A list as a row of numbered boxes, starting at 0. Each kind shows one block:
 * add at the end, insert and shift along, delete and close the gap, replace
 * one box, or get a copy out of one.
 */
import { faListOl } from "@fortawesome/free-solid-svg-icons";
import { ease, Loop, partAt, sum } from "./loop.svelte";
import Readout from "./Readout.svelte";

interface Props {
	kind: "add" | "insert" | "delete" | "replace" | "get";
	/** The name the student gave the list */
	name?: string;
	playing: boolean;
	/** The step of the explanation that is on screen (0 to 2) */
	step?: number;
	label: string;
}
let { kind, name = "", playing, step = $bindable(0), label }: Props = $props();

// The list as it is, then the two things the block does.
const PARTS = [3500, 3500, 3500];
const START = [4, 9, 2];
const NEW = 7;
const AT = 1; // the box that insert, delete, replace and get work on
const SLOT = 58;
const xOf = (index: number) => 89 + index * SLOT;

const loop = new Loop({
	duration: () => sum(PARTS),
	still: sum(PARTS) - 1,
	playing: () => playing,
});
const part = $derived(partAt(loop.t, PARTS));
const first = $derived([0, ease(part.elapsed / 1500), 1][part.index]);
const second = $derived([0, 0, ease(part.elapsed / 1500)][part.index]);

/** Where each value of the starting list is drawn, and how visible it is */
const items = $derived(
	START.map((value, index) => {
		let slot = index;
		let lift = 0;
		let opacity = 1;
		if (kind === "insert" && index >= AT) slot += first;
		if (kind === "delete" && index === AT) {
			lift = 44 * first;
			opacity = 1 - first;
		}
		if (kind === "delete" && index > AT) slot -= second;
		if (kind === "replace" && index === AT) opacity = 1 - first;
		return { value, x: xOf(slot), lift, opacity };
	}),
);
// The new value flying in, or the copy flying out.
const chip = $derived.by(() => {
	const drop = (k: number) => 14 + 66 * k;
	if (kind === "add" && first > 0)
		return { x: xOf(START.length), y: drop(first), value: NEW };
	if (kind === "replace" && first > 0)
		return { x: xOf(AT), y: drop(first), value: NEW };
	if (kind === "insert" && second > 0)
		return { x: xOf(AT), y: drop(second), value: NEW };
	if (kind === "get" && first > 0)
		return { x: xOf(AT), y: 80 - 50 * first, value: START[AT] };
});

const contents = $derived.by(() => {
	const list = [...START];
	if (kind === "add" && first === 1) list.push(NEW);
	if (kind === "insert" && second === 1) list.splice(AT, 0, NEW);
	if (kind === "delete" && first === 1) list.splice(AT, 1);
	if (kind === "replace" && first === 1) list[AT] = NEW;
	return list;
});
const short = $derived(name.length > 9 ? `${name.slice(0, 8)}…` : name);

$effect(() => {
	step = part.index;
});
</script>

<svg viewBox="0 0 352 132" role="img" aria-label={label} class="sensor-art block w-full">
	{#each [0, 1, 2, 3] as index}
		<rect x={xOf(index) - 24} y="58" width="48" height="44" rx="8" class="thin" opacity="0.25" stroke-dasharray="5 6" />
		<text x={xOf(index)} y="122" class="label" text-anchor="middle">{index}</text>
	{/each}

	{#each items as item}
		<g transform="translate({item.x} {80 - item.lift})" opacity={item.opacity}>
			<rect x="-24" y="-22" width="48" height="44" rx="8" class="white line" />
			<text y="7" class="value">{item.value}</text>
		</g>
	{/each}

	{#if chip}
		<g transform="translate({chip.x} {chip.y})">
			<rect x="-24" y="-22" width="48" height="44" rx="8" class="board line" />
			<text y="7" class="value" style:fill="#fff">{chip.value}</text>
		</g>
	{/if}
</svg>

<Readout
	items={[
		{
			icon: faListOl,
			text: `${short ? `${short}: ` : ""}${contents.join(", ")}`,
			strong: true,
		},
	]}
/>
