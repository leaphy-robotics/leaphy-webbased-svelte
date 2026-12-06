<script lang="ts">
/**
 * A laptop and a robot talking over Bluetooth. Setup: the robot calls out its
 * name and the laptop picks it. Update: messages wait until the block lets them
 * in. Pressed: holding a key on the laptop makes the block answer true.
 */
import {
	faCheck,
	faEnvelope,
	faKeyboard,
	faTowerBroadcast,
	faXmark,
} from "@fortawesome/free-solid-svg-icons";
import { _ } from "svelte-i18n";
import { clamp, ease, Loop, lerp, partAt, sum } from "./loop.svelte";
import Readout from "./Readout.svelte";

interface Props {
	kind: "setup" | "update" | "pressed";
	/** The key the "is pressed" block asks about */
	key?: string;
	/** The Bluetooth name from the setup block */
	name?: string;
	playing: boolean;
	/** The step of the explanation that is on screen (0 to 2) */
	step?: number;
	label: string;
}
let {
	kind,
	key = "W",
	name = "Leaphy",
	playing,
	step = $bindable(0),
	label,
}: Props = $props();

// svelte-ignore state_referenced_locally
const PARTS =
	kind === "pressed" ? [3500, 3500, 3000, 1500] : [3500, 3500, 4000];
const AIR = [128, 226]; // from the laptop's edge to the robot's
const CROSSING = 3000; // ms, slowed down so you can follow it
const DOWN = 800; // when the key goes down
const SENT = PARTS[0]; // when the first wave leaves
const RELEASED = PARTS[0] + PARTS[1] + PARTS[2];

const loop = new Loop({
	duration: () => sum(PARTS),
	still: PARTS[0] + PARTS[1] + 1,
	playing: () => playing,
});
const part = $derived(partAt(loop.t, PARTS));

// svelte-ignore state_referenced_locally
const held = $derived(
	kind === "pressed" ? loop.t >= DOWN && loop.t < RELEASED : kind === "update",
);
// Waves keep leaving the sender. Each crosses the whole gap, also after the key is let go.
const waves = $derived(
	[0, 1, 2]
		.map((index) => {
			const flown = ((loop.t / CROSSING + index / 3) % 1) * CROSSING;
			return { left: loop.t - flown, k: flown / CROSSING };
		})
		.filter(({ left }) =>
			kind === "pressed"
				? left >= SENT && left < RELEASED
				: kind === "setup" && part.index === 0,
		)
		// The robot calls out towards the laptop; key presses go the other way.
		.map(({ k }) => lerp(AIR[0], AIR[1], kind === "setup" ? 1 - k : k)),
);
const arrived = $derived(
	kind === "pressed"
		? loop.t >= SENT + CROSSING && loop.t < RELEASED
		: kind === "update" && part.index === 2,
);
const linked = $derived(
	kind === "setup" ? [0, ease(part.progress * 2), 1][part.index] : 0,
);
// Messages that have reached the robot but are not read yet.
const entering = $derived(
	kind === "update" && part.index === 1 ? ease(part.progress * 2) : 0,
);
const waiting = $derived(
	kind === "update" && part.index < 2 && entering < 1 ? 3 : 0,
);
const short = $derived(name.length > 10 ? `${name.slice(0, 9)}…` : name);

$effect(() => {
	step = Math.min(part.index, 2);
});
</script>

<svg viewBox="0 0 352 140" role="img" aria-label={label} class="sensor-art block w-full">
	{#if linked > 0}
		<path
			d="M{AIR[0]} 72 H{lerp(AIR[0], AIR[1], linked)}"
			class="thin dominant"
			stroke-width="4"
			stroke-dasharray={part.index === 2 ? undefined : "2 9"}
		/>
	{/if}
	{#each waves as x}
		<path d="M{x} 58 q{kind === 'setup' ? -8 : 8} 14 0 28" class="thin dominant" stroke-width="4" />
	{/each}

	<!-- The laptop, with the remote control on its screen -->
	<path d="M16 100 H124 l-8 12 H24 Z" class="ground line" />
	<rect x="28" y="34" width="84" height="62" rx="6" class="white line" />
	{#if kind === "setup"}
		{#each [46, 61, 76] as y, index}
			<rect
				x="38"
				{y}
				width="64"
				height="10"
				rx="5"
				class={index === 1 && part.index > 0 ? "board" : "placeholder"}
			/>
		{/each}
	{:else}
		<rect x="52" y={held ? 52 : 48} width="36" height="30" rx="7" class="line {held ? 'board' : 'white'}" />
		<text x="70" y={held ? 72 : 68} class="small" style:fill={held ? "#fff" : undefined}>{key.slice(0, 2)}</text>
	{/if}

	{#if kind === "update"}
		<!-- Messages wait at the robot until "Update Bluetooth" reads them -->
		{#each [0, 1, 2] as index}
			<circle
				cx={lerp(218 - index * 16, 262, entering)}
				cy="72"
				r="6"
				fill="var(--brand-accent)"
				class="line"
				stroke-width="2.5"
				opacity={part.index === 2 ? 0 : 1 - clamp(entering * 1.5 - 0.5)}
			/>
		{/each}
	{/if}

	<rect x="236" y="48" width="52" height="52" rx="10" class="board line" />
	<circle cx="252" cy="68" r="6" class="white line" stroke-width="3" />
	<circle cx="272" cy="68" r="6" class="white line" stroke-width="3" />
	{#if kind === "setup"}
		<text x="262" y="124" class="label" text-anchor="middle">{short}</text>
	{:else}
		<circle cx="262" cy="26" r="11" class="white line" />
		{#if arrived}
			<circle cx="262" cy="26" r="9" class="glow" />
		{/if}
	{/if}
</svg>

{#if kind === "pressed"}
	<Readout
		items={[
			{ icon: faKeyboard, text: key },
			{
				icon: arrived ? faCheck : faXmark,
				text: $_(arrived ? "CONCEPT_TRUE" : "CONCEPT_FALSE"),
				strong: true,
			},
		]}
	/>
{:else if kind === "update"}
	<Readout items={[{ icon: faEnvelope, text: String(waiting), strong: true }]} />
{:else}
	<Readout items={[{ icon: faTowerBroadcast, text: short, strong: true }]} />
{/if}
