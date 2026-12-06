<script lang="ts">
/**
 * The four steps of teaching the robot, drawn after the analogies in the guide:
 * sensors are its senses, examples are flashcards, training is studying, and
 * the result is an exam with cards it has never seen.
 */
import {
	faBrain,
	faCheck,
	faLayerGroup,
	faRulerHorizontal,
	faXmark,
} from "@fortawesome/free-solid-svg-icons";
import { CROSS, clamp, ease, Loop, lerp, TICK } from "./loop.svelte";
import Readout from "./Readout.svelte";

interface Props {
	kind: "prepare" | "collect" | "train" | "result";
	playing: boolean;
	step?: number;
	label: string;
}
let { kind, playing, step = $bindable(0), label }: Props = $props();

const CARD = 1500; // ms a flashcard is on screen
// Which class each recorded example is of: about the same number of each.
const recorded = [0, 0, 1, 0, 1, 1, 0, 1];
// What the brain answers while studying: mostly wrong at first, mostly right an epoch later.
const studied = [
	false,
	false,
	true,
	false,
	true,
	true,
	false,
	true,
	true,
	true,
	false,
	true,
	true,
	true,
	true,
	true,
];
// The exam: one card of the eight is mixed up.
const exam = [true, true, true, false, true, true, true, true];
// svelte-ignore state_referenced_locally
const answers = kind === "train" ? studied : exam;
// svelte-ignore state_referenced_locally
const TOTAL = {
	prepare: 12000,
	collect: recorded.length * CARD + 2000,
	train: studied.length * CARD,
	result: exam.length * CARD + 2000,
}[kind];

const loop = new Loop({
	duration: () => TOTAL,
	still: TOTAL - 2100,
	playing: () => playing,
});
const card = $derived(Math.floor(loop.t / CARD));
const within = $derived((loop.t % CARD) / CARD);
const colours = ["var(--dominant)", "var(--chart-3)"];

// Prepare: first the wall moves and the reading follows, then it changes colour and nothing happens.
const near = $derived(
	loop.t < 6000 ? 0.5 + 0.4 * Math.sin((loop.t / 6000) * Math.PI * 2) : 0.5,
);
const painted = $derived(
	loop.t >= 6000 ? Math.floor((loop.t - 6000) / 1500) % 2 : 0,
);

// Collect: how many cards are on each pile.
const piles = $derived(
	[0, 1].map(
		(pile) =>
			recorded
				.slice(0, Math.min(card + (within > 0.7 ? 1 : 0), recorded.length))
				.filter((c) => c === pile).length,
	),
);

// Train and result: the answers so far, and how often the brain has corrected itself.
const answered = $derived(
	answers.slice(0, Math.min(card + (within > 0.6 ? 1 : 0), answers.length)),
);
const right = $derived(answered.filter(Boolean).length);
const corrections = $derived(answered.length - right);
const links = [0, 1, 2].flatMap((from) => [0, 1].map((to) => ({ from, to })));
// Every correction changes how strongly the parts of the brain are connected.
const strength = (index: number) =>
	kind === "result"
		? 2 + ((index * 7) % 4)
		: 1.5 + ((index * 5 + corrections * (index + 2)) % 5);
const showing = $derived(card < answers.length);

$effect(() => {
	step = 0;
});
</script>

<svg viewBox="0 0 352 150" role="img" aria-label={label} class="sensor-art block w-full">
	{#if kind === "prepare"}
		{@const wall = lerp(140, 280, near)}
		<path d="M78 76 H{wall}" class="thin dominant" stroke-width="4" stroke-dasharray="2 10" />
		<rect x="30" y="50" width="52" height="52" rx="10" class="board line" />
		<circle cx="46" cy="70" r="6" class="white line" stroke-width="3" />
		<circle cx="66" cy="70" r="6" class="white line" stroke-width="3" />
		<rect x={wall} y="30" width="18" height="92" rx="6" class="line" fill={loop.t < 6000 ? "#fff" : painted ? "var(--dominant)" : "var(--danger)"} />
	{:else if kind === "collect"}
		<!-- Hold the key of a class, and a card with what the sensors notice lands on its pile -->
		{#each [0, 1] as pile}
			{#each Array(piles[pile]) as _, index}
				<g transform="translate({206 + pile * 78} {96 - index * 7})">
					<rect x="-24" y="-16" width="48" height="32" rx="6" class="white line" />
					<rect x="-18" y="-10" width="12" height="20" rx="3" fill={colours[pile]} />
				</g>
			{/each}
		{/each}
		{#if card < recorded.length}
			{@const pile = recorded[card]}
			{@const held = within < 0.55}
			<rect x="34" y={held ? 66 : 60} width="44" height="36" rx="8" class="line" fill={held ? colours[pile] : "#fff"} />
			<rect x="26" y="92" width="60" height="18" rx="6" class="chip line" />
			{#if within > 0.25 && within <= 0.7}
				{@const k = ease((within - 0.25) / 0.45)}
				<g transform="translate({lerp(110, 206 + pile * 78, k)} {lerp(70, 96 - piles[pile] * 7, k) - 30 * Math.sin(k * Math.PI)})">
					<rect x="-24" y="-16" width="48" height="32" rx="6" class="white line" />
					<rect x="-18" y="-10" width="12" height="20" rx="3" fill={colours[pile]} />
				</g>
			{/if}
		{:else}
			<rect x="34" y="60" width="44" height="36" rx="8" class="white line" />
			<rect x="26" y="92" width="60" height="18" rx="6" class="chip line" />
		{/if}
	{:else}
		<!-- A card goes to the brain, the brain answers, and a wrong answer changes the brain -->
		{#each links as link, index}
			<path d="M150 {40 + link.from * 35} L232 {58 + link.to * 34}" class="thin" stroke-width={strength(index)} opacity="0.7" />
		{/each}
		{#each [0, 1, 2] as node}
			<circle cx="150" cy={40 + node * 35} r="10" class="board line" />
		{/each}
		{#each [0, 1] as node}
			<circle cx="232" cy={58 + node * 34} r="10" class="line" fill={colours[node]} />
		{/each}

		{#if showing}
			{@const k = ease(within / 0.35)}
			<g transform="translate({lerp(46, 96, k)} 75)" opacity={1 - clamp((within - 0.85) / 0.15)}>
				<rect x="-24" y="-16" width="48" height="32" rx="6" class="white line" stroke-dasharray={kind === "result" ? "6 6" : undefined} />
				<rect x="-18" y="-10" width="12" height="20" rx="3" fill={colours[card % 2]} />
			</g>
			{#if within > 0.5}
				<path
					d={answers[card] ? TICK : CROSS}
					transform="translate(288 75) scale(1.6)"
					class="mark"
					stroke={answers[card] ? "var(--success)" : "var(--danger)"}
				/>
			{/if}
		{/if}
	{/if}
</svg>

{#if kind === "prepare"}
	<Readout items={[{ icon: faRulerHorizontal, text: `${Math.round(5 + near * 35)} cm`, strong: true }]} />
{:else if kind === "collect"}
	<Readout
		items={[
			{ icon: faLayerGroup, text: String(piles[0]), strong: true },
			{ icon: faLayerGroup, text: String(piles[1]), strong: true },
		]}
	/>
{:else if kind === "train"}
	<Readout
		items={[
			{ icon: faBrain, text: `${answered.length ? Math.round((answered.slice(-8).filter(Boolean).length / Math.min(answered.length, 8)) * 100) : 0} %`, strong: true },
		]}
	/>
{:else}
	<Readout
		items={[
			{ icon: faCheck, text: String(right), strong: true },
			{ icon: faXmark, text: String(corrections), strong: true },
		]}
	/>
{/if}
