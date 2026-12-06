<script lang="ts">
/**
 * The I2C module as a switch: the robot's one line is connected to a single
 * channel at a time, and only the sensor on that channel gets to talk.
 */
import { faCodeBranch } from "@fortawesome/free-solid-svg-icons";
import { _ } from "svelte-i18n";
import { ease, Loop, partAt, sum } from "./loop.svelte";
import Readout from "./Readout.svelte";

interface Props {
	playing: boolean;
	/** The step of the explanation that is on screen (0 to 2) */
	step?: number;
	label: string;
}
let { playing, step = $bindable(0), label }: Props = $props();

// Everything on one line, the switch picks a channel, that sensor talks.
const PARTS = [3500, 3500, 4000];
const order = [0, 2, 1, 3];
// Where each channel leaves the module, and where its sensor sits.
const ports = [43, 61, 79, 97];
const sensors = [18, 52, 88, 122];

const loop = new Loop({
	duration: () => sum(PARTS),
	still: PARTS[0] + PARTS[1] + 1,
	playing: () => playing,
});
const part = $derived(partAt(loop.t, PARTS));
const channel = $derived(order[loop.cycle % order.length]);
const previous = $derived(
	order[(loop.cycle + order.length - 1) % order.length],
);
const chosen = $derived(part.index > 0);

const arm = $derived(
	part.index === 0
		? ports[previous]
		: ports[previous] +
				(ports[channel] - ports[previous]) *
					ease(part.index === 1 ? part.progress * 2.5 : 1),
);

// A message travels from the sensor, through the switch, to the robot.
const message = $derived.by(() => {
	const route = [
		[250, sensors[channel]],
		[172, ports[channel]],
		[136, 70],
		[72, 70],
	];
	const lengths = route
		.slice(1)
		.map(([x, y], index) =>
			Math.hypot(x - route[index][0], y - route[index][1]),
		);
	let distance = ((part.elapsed / 1600) % 1) * sum(lengths);
	let leg = 0;
	while (leg < lengths.length - 1 && distance > lengths[leg]) {
		distance -= lengths[leg];
		leg++;
	}
	const k = distance / lengths[leg];
	return [
		route[leg][0] + (route[leg + 1][0] - route[leg][0]) * k,
		route[leg][1] + (route[leg + 1][1] - route[leg][1]) * k,
	];
});

$effect(() => {
	step = part.index;
});
</script>

<svg viewBox="0 0 352 140" role="img" aria-label={label} class="sensor-art block w-full">
	{#each sensors as y, index}
		{@const live = chosen && index === channel}
		<path
			d="M172 {ports[index]} L250 {y}"
			class="thin"
			class:dominant={live}
			stroke-width={live ? 4 : 3}
			opacity={live ? 1 : 0.3}
		/>
		<rect x="250" y={y - 11} width="22" height="22" rx="5" class="chip line" />
		<text x="282" y={y + 5} class="label">{index}</text>
	{/each}

	<!-- The robot and its one I2C line -->
	<path d="M72 70 H132" class="thin" stroke-width="4" />
	<rect x="20" y="48" width="52" height="44" rx="8" class="board line" />
	<circle cx="36" cy="66" r="6" class="white line" />
	<circle cx="56" cy="66" r="6" class="white line" />

	<rect x="128" y="30" width="44" height="80" rx="10" class="white line" />
	<path d="M136 70 L166 {arm}" class="thin" stroke-width="4" />
	<circle cx="136" cy="70" r="4" class="chip" />

	{#if part.index === 2}
		<circle cx={message[0]} cy={message[1]} r="6" fill="var(--brand-accent)" class="line" stroke-width="3" />
	{/if}
</svg>

<Readout
	items={[
		{
			icon: faCodeBranch,
			text: `${$_("SENSOR_I2C_CHANNEL")} ${chosen ? channel : "?"}`,
			strong: true,
			muted: !chosen,
		},
	]}
/>
