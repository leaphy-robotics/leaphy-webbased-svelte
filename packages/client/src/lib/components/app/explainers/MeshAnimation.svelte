<script lang="ts">
/**
 * Four robots in a mesh. Not every robot can reach every other one, so signals
 * hop through the robot in the middle. Each kind shows one mesh block.
 */
import { clamp, Loop, lerp, partAt, sum } from "./loop.svelte";

interface Props {
	kind: "setup" | "update" | "broadcast" | "send" | "receive";
	playing: boolean;
	/** The step of the explanation that is on screen (0 to 2) */
	step?: number;
	label: string;
}
let { kind, playing, step = $bindable(0), label }: Props = $props();

const PARTS = [3500, 3500, 4000];
const HOP = 1700; // ms for a signal to get from one robot to the next
const SECOND = PARTS[0] + PARTS[1];

// "a" is this robot when sending, "c" when receiving; "b" sits between them.
const robots = { a: [48, 76], b: [150, 40], c: [252, 76], d: [150, 116] };
type Robot = keyof typeof robots;
const links: [Robot, Robot][] = [
	["a", "b"],
	["b", "c"],
	["b", "d"],
];

const hop = (from: Robot, to: Robot, start: number) => ({ from, to, start });
const there = [hop("a", "b", PARTS[0]), hop("b", "c", PARTS[0] + HOP)];
// svelte-ignore state_referenced_locally
const signals = {
	setup: [hop("a", "b", SECOND), hop("b", "c", SECOND + HOP)],
	update: [...there, hop("d", "b", SECOND), hop("b", "a", SECOND + HOP)],
	broadcast: [...there, hop("b", "d", PARTS[0] + HOP)],
	send: there,
	receive: there,
}[kind];
// svelte-ignore state_referenced_locally
const reacting = (<Record<string, Robot[]>>{
	setup: [],
	update: [],
	broadcast: ["b", "c", "d"],
	send: ["c"],
	receive: ["c"],
})[kind];
// svelte-ignore state_referenced_locally
const calling = (<Record<string, Robot[]>>{
	setup: [],
	update: ["a", "b", "c", "d"],
	broadcast: ["a"],
	send: ["a"],
	receive: [],
})[kind];

const loop = new Loop({
	duration: () => sum(PARTS),
	still: PARTS[0] + HOP * 1.5,
	playing: () => playing,
});
const part = $derived(partAt(loop.t, PARTS));
const pulse = $derived((loop.t / 1400) % 1);

const flying = $derived(
	signals
		.filter((signal) => loop.t >= signal.start && loop.t < signal.start + HOP)
		.map((signal) => {
			const k = (loop.t - signal.start) / HOP;
			const [from, to] = [robots[signal.from], robots[signal.to]];
			return [lerp(from[0], to[0], k), lerp(from[1], to[1], k)];
		}),
);

$effect(() => {
	step = part.index;
});
</script>

<svg viewBox="0 0 352 150" role="img" aria-label={label} class="sensor-art block w-full">
	{#each links as [from, to], index}
		<!-- While setting up, the robots find each other one link at a time -->
		<path
			d="M{robots[from][0]} {robots[from][1]} L{robots[to][0]} {robots[to][1]}"
			class="thin"
			stroke-width="4"
			opacity={kind === "setup" && part.index === 0 ? clamp((part.elapsed - 600 - index * 900) / 700) : 1}
		/>
	{/each}

	{#each Object.entries(robots) as [name, [x, y]]}
		{@const robot = name as Robot}
		{#if part.index === 0 && calling.includes(robot)}
			<circle cx={x} cy={y} r={22 + pulse * 14} class="thin accent" opacity={1 - pulse} />
		{/if}
		{#if kind === "receive" && robot === "c" && part.index < 2}
			<circle cx={x} cy={y} r="29" class="thin" stroke-dasharray="4 7" />
		{/if}
		<g transform="translate({x} {y})">
			<rect
				x="-18"
				y="-18"
				width="36"
				height="36"
				rx="9"
				class="line {part.index === 2 && reacting.includes(robot) ? 'glow' : 'board'}"
			/>
			<circle cx="-7" cy="-3" r="4.5" class="white line" stroke-width="2.5" />
			<circle cx="7" cy="-3" r="4.5" class="white line" stroke-width="2.5" />
		</g>
	{/each}

	{#each flying as [x, y]}
		<circle cx={x} cy={y} r="7" fill="var(--brand-accent)" class="line" stroke-width="3" />
	{/each}
</svg>
