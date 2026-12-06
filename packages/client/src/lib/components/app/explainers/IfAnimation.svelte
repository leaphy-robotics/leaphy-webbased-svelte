<script lang="ts">
/**
 * An if block checks its question once: a number arrives, the answer is yes or
 * no, and the marker takes the matching branch. Each round the number differs,
 * so both answers are shown.
 */
import {
	faCheck,
	faQuestion,
	faXmark,
} from "@fortawesome/free-solid-svg-icons";
import Block from "./Block.svelte";
import { CROSS, ease, Loop, lerp, partAt, sum, TICK } from "./loop.svelte";
import Readout from "./Readout.svelte";

interface Props {
	/** Whether the block has an "else" part */
	hasElse?: boolean;
	playing: boolean;
	/** The step of the explanation that is on screen (0 to 2) */
	step?: number;
	label: string;
}
let { hasElse = false, playing, step = $bindable(0), label }: Props = $props();

// The number arrives, the answer shows, the branch runs, the program carries on.
const PARTS = [1200, 2300, 3500, 2500];
const LIMIT = 10;
const numbers = [8, 25];
// Where the block starts, and the middle of each block the marker can point at.
// svelte-ignore state_referenced_locally
const TOP = hasElse ? 6 : 10;
const HEAD = TOP + 12;
const DO = TOP + 36;
const ELSE = TOP + 76;
// svelte-ignore state_referenced_locally
const NEXT = TOP + (hasElse ? 116 : 76);

const loop = new Loop({
	duration: () => sum(PARTS),
	still: PARTS[0] + PARTS[1] + 1,
	playing: () => playing,
});
const part = $derived(partAt(loop.t, PARTS));
const number = $derived(numbers[loop.cycle % numbers.length]);
const yes = $derived(number < LIMIT);
const question = $derived(`${part.index === 0 ? "?" : number} < ${LIMIT}`);

// Where the marker is in each part: at the question, in a branch, at the block underneath.
const branch = $derived(yes ? DO : hasElse ? ELSE : NEXT);
const y = $derived(
	[
		HEAD,
		HEAD,
		lerp(HEAD, branch, ease(part.elapsed / 400)),
		lerp(branch, NEXT, ease(part.elapsed / 400)),
	][part.index],
);
// "do" switches the lamp on. "else", or the block underneath, switches it off.
const lit = $derived.by(() => {
	if (part.index < 2) return hasElse && loop.cycle > 0 && !yes;
	if (hasElse) return yes;
	return yes && part.index === 2;
});

$effect(() => {
	step = part.index < 2 ? 0 : yes ? 1 : 2;
});
</script>

<svg viewBox="0 {hasElse ? -10 : -6} 352 {hasElse ? 160 : 128}" role="img" aria-label={label} class="sensor-art block w-full">
	<Block shape={hasElse ? "ifElse" : "if"} x={70} y={TOP} explained />

	<!-- The question, and its answer once checked -->
	<rect x="102" y={HEAD - 9} width="74" height="18" rx="9" class="white" />
	<text x="139" y={HEAD + 5} class="small">{question}</text>
	{#if part.index > 0}
		<path d={yes ? TICK : CROSS} transform="translate(196 {HEAD}) scale(0.9)" class="mark" stroke="#fff" />
	{/if}

	<Block shape="stack" x={78} y={DO - 12} />
	<circle cx="114" cy={DO} r="5" class="dot-on" />
	<rect x="126" y={DO - 3} width="38" height="6" rx="3" class="placeholder" />

	{#if hasElse}
		<Block shape="stack" x={78} y={ELSE - 12} />
		<circle cx="114" cy={ELSE} r="4.5" class="dot-off" />
		<rect x="126" y={ELSE - 3} width="38" height="6" rx="3" class="placeholder" />
		<Block shape="stack" x={70} y={NEXT - 12} />
		<rect x="106" y={NEXT - 3} width="46" height="6" rx="3" class="placeholder" />
	{:else}
		<!-- The block underneath switches the lamp off again -->
		<Block shape="stack" x={70} y={NEXT - 12} />
		<circle cx="106" cy={NEXT} r="4.5" class="dot-off" />
		<rect x="118" y={NEXT - 3} width="38" height="6" rx="3" class="placeholder" />
	{/if}

	<path d="M0 -8 L13 0 L0 8 Z" transform="translate(48 {y})" class="playhead" />

	<circle cx="292" cy="66" r="21" class="lamp" />
	{#if lit}
		<circle cx="292" cy="66" r="19.5" class="glow" />
	{/if}
</svg>

<Readout
	items={[
		part.index === 0
			? { icon: faQuestion, text: question, strong: true, muted: true }
			: { icon: yes ? faCheck : faXmark, text: question, strong: true },
	]}
/>
