<script lang="ts">
/**
 * The RGB sensor shines white light on a coloured card, only the card's own
 * colour comes back, and the red, green and blue readings fill up to match.
 */
import { clamp, ease, Loop } from "./loop.svelte";

interface Props {
	playing: boolean;
	/** The step of the explanation that is on screen (0 to 2) */
	step?: number;
	label: string;
}
let { playing, step = $bindable(0), label }: Props = $props();

// Slow enough to read the step that goes with each part.
const FLIGHT = 3000;
const FILL = 1000;
const HOLD = 3500;
const SWAP = 900;
const TOTAL = FLIGHT * 2 + FILL + HOLD + SWAP;

const FACE = 56;
const CARD = 236;

// What getColor() returns for each card: 0 to 255 per channel.
const cards = [
	{ fill: "var(--danger)", rgb: [194, 65, 45] },
	{ fill: "var(--success)", rgb: [35, 132, 90] },
	{ fill: "var(--chart-3)", rgb: [217, 163, 63] },
];
const channels = [
	{ name: "R", color: "var(--danger)" },
	{ name: "G", color: "var(--success)" },
	{ name: "B", color: "var(--dominant)" },
];

const loop = new Loop({
	duration: () => TOTAL,
	still: FLIGHT * 2 + FILL,
	playing: () => playing,
});

const card = $derived(cards[loop.cycle % cards.length]);
const phase = $derived(
	loop.t < FLIGHT
		? "out"
		: loop.t < FLIGHT * 2
			? "back"
			: loop.t < TOTAL - SWAP
				? "result"
				: "swap",
);
const beads = [0, 26, 52];
// Every dash flies the whole way: out from the LED until it sinks into the
// card, and back from the card until it sinks into the sensor.
const SPAN = [FACE + 4, CARD - 4];
const DASH = 14;
const dashes = $derived(
	phase === "swap"
		? []
		: beads.flatMap((offset) => {
				const out = FACE + (CARD - FACE) * (loop.t / FLIGHT) - offset;
				const back = CARD - (CARD - FACE) * (loop.t / FLIGHT - 1) + offset;
				return [
					{ from: out - DASH, to: out, returning: false },
					{ from: back, to: back + DASH, returning: true },
				]
					.map((dash) => ({
						...dash,
						from: Math.max(dash.from, SPAN[0]),
						to: Math.min(dash.to, SPAN[1]),
					}))
					.filter((dash) => dash.to > dash.from);
			}),
);
const filled = $derived(
	phase === "result" ? ease((loop.t - FLIGHT * 2) / FILL) : 0,
);
// The old card leaves to the right and the next one arrives from there.
const swap = $derived(
	phase === "swap" ? clamp((loop.t - (TOTAL - SWAP)) / SWAP) : 0,
);
const shown = $derived(
	swap > 0.5 ? cards[(loop.cycle + 1) % cards.length] : card,
);
const slide = $derived(
	swap > 0.5 ? (1 - ease(swap * 2 - 1)) * 120 : ease(swap * 2) * 120,
);

$effect(() => {
	step = { out: 0, back: 1, result: 2, swap: 0 }[phase];
});
</script>

<svg viewBox="0 20 352 132" role="img" aria-label={label} class="block w-full">
	<rect x="26" y="42" width="16" height="88" rx="5" class="board line" />
	<!-- Its white LED on top, the colour chip below -->
	<rect x="40" y="52" width="16" height="26" rx="5" class="white line" />
	<rect x="40" y="92" width="16" height="30" rx="5" class="chip line" />

	<rect
		x={CARD + slide}
		y="40"
		width="64"
		height="92"
		rx="8"
		class="line"
		fill={shown.fill}
	/>

	{#each dashes as dash}
		{@const y = dash.returning ? 107 : 65}
		<line x1={dash.from} y1={y} x2={dash.to} y2={y} class="bead-outline" />
		<line
			x1={dash.from}
			y1={y}
			x2={dash.to}
			y2={y}
			class="bead"
			stroke={dash.returning ? card.fill : "#fff"}
		/>
	{/each}
</svg>

<div class="grid grid-cols-3 gap-4 border-t border-line px-4 py-3 text-sm font-medium tabular-nums">
	{#each channels as channel, index}
		<div class="flex flex-col gap-1">
			<div class="flex items-baseline justify-between">
				<span class="text-muted-foreground">{channel.name}</span>
				<span class="font-semibold">{phase === "result" ? Math.round(card.rgb[index] * filled) : 0}</span>
			</div>
			<div class="h-2 overflow-hidden rounded-full bg-surface-strong">
				<div
					class="h-full origin-left rounded-full"
					style:background={channel.color}
					style:transform="scaleX({phase === 'result' ? (card.rgb[index] / 255) * filled : 0})"
				></div>
			</div>
		</div>
	{/each}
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
	.bead-outline,
	.bead {
		fill: none;
		stroke-linecap: round;
	}
	.bead-outline {
		stroke: var(--ink);
		stroke-width: 10;
	}
	.bead {
		stroke-width: 4;
	}
</style>
