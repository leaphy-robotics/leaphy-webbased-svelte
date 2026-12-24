<script lang="ts">
/**
 * What a pin reads. Digital: a button puts voltage on the wire or takes it
 * off, and the pin says 1 or 0. Pull-up: the pin keeps voltage on the wire by
 * itself, until the button takes it to ground. Analog: a dial lets more or less through, and
 * the pin says how much, from 0 to 1023.
 */
import { faBolt } from "@fortawesome/free-solid-svg-icons";
import { ease, Loop, partAt, sum } from "./loop.svelte";
import Readout from "./Readout.svelte";

interface Props {
	kind: "digital" | "pullup" | "analog";
	playing: boolean;
	/** The step of the explanation that is on screen (0 to 2) */
	step?: number;
	label: string;
}
let { kind, playing, step = $bindable(0), label }: Props = $props();

// svelte-ignore state_referenced_locally
const digital = kind !== "analog";
// svelte-ignore state_referenced_locally
const pullup = kind === "pullup";
const PARTS = digital ? [3500, 3500, 3500] : [3500, 4000, 4000, 1000];
const WIRE = digital ? 86 : 70;

const loop = new Loop({
	duration: () => sum(PARTS),
	still: PARTS[0] + PARTS[1] - 1,
	playing: () => playing,
});
const part = $derived(partAt(loop.t, PARTS));

/** How much voltage is on the wire, from 0 to 1 */
const level = $derived(
	digital
		? (pullup ? [1, 0, 1] : [0, 1, 0])[part.index]
		: [
				0.5,
				0.5 + 0.5 * ease(part.progress),
				1 - ease(part.progress),
				0.5 * ease(part.progress),
			][part.index],
);

/** Without a pull-up the button puts voltage on the wire, with one it takes it away */
const pressed = $derived(pullup ? level === 0 : level === 1);

$effect(() => {
	step = [0, 1, 2, 0][part.index];
});
</script>

<svg viewBox="0 0 352 140" role="img" aria-label={label} class="sensor-art block w-full">
	<!-- The wire to the pin, coloured in when there is voltage on it -->
	<line x1="92" y1={WIRE} x2="250" y2={WIRE} class="bead-outline" />
	<line x1="92" y1={WIRE} x2="250" y2={WIRE} class="bead" stroke="#fff" />
	<line x1="92" y1={WIRE} x2="250" y2={WIRE} class="bead dominant" opacity={level} />

	{#if digital}
		<rect x="44" y={pressed ? 64 : 54} width="36" height="26" rx="6" class="white line" />
		<rect x="32" y="74" width="60" height="24" rx="6" class="chip line" />
	{:else}
		<circle cx="62" cy="70" r="30" class="white line" />
		<circle cx="43" cy="92" r="2.5" class="chip" />
		<circle cx="81" cy="92" r="2.5" class="chip" />
		<path d="M62 70 V50" class="thin" stroke-width="5" transform="rotate({-135 + 270 * level} 62 70)" />
	{/if}

	<!-- The pin, filling up with what it reads -->
	<rect x="250" y="16" width="30" height="108" rx="8" class="white line" />
	<rect x="255" y={119 - level * 98} width="20" height={level * 98} rx="4" class="board" />
</svg>

<Readout
	items={[
		{
			icon: faBolt,
			text: String(Math.round(level * (digital ? 1 : 1023))),
			strong: true,
		},
	]}
/>
