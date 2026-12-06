<script lang="ts">
/**
 * PWM: the pin can only be on or off, so it flicks. Slowly at first, so the
 * LED visibly blinks; then fast, so the blinking blurs into a brightness; then
 * the share of time it is on changes, and the brightness follows.
 */
import { faLightbulb, faWaveSquare } from "@fortawesome/free-solid-svg-icons";
import { ease, Loop, partAt, sum } from "./loop.svelte";
import Readout from "./Readout.svelte";

interface Props {
	playing: boolean;
	/** The step of the explanation that is on screen (0 to 2) */
	step?: number;
	label: string;
}
let { playing, step = $bindable(0), label }: Props = $props();

// Blinking slowly, speeding up, changing how long it stays on, back to the start.
const PARTS = [3500, 4000, 6500, 1000];
const SLOW = 1.2; // flicks per second
const FAST = 2.5;
const WIDE = 80; // px one flick takes on the drawing
const NARROW = 32;
const LEFT = 24;
const PIN = 236;
const ON = 44; // y of the line while the pin is on
const OFF = 100;

const loop = new Loop({
	duration: () => sum(PARTS),
	still: PARTS[0] + PARTS[1] + PARTS[2] * 0.4,
	playing: () => playing,
});
const part = $derived(partAt(loop.t, PARTS));

/** The share of each flick the pin is on, from 0 to 1 */
const duty = $derived.by(() => {
	const p = part.progress;
	if (part.index < 2) return 0.5;
	if (part.index === 3) return 0.9 - 0.4 * ease(p);
	// Down to mostly off, hold, up to mostly on, hold.
	return p < 0.5 ? 0.5 - 0.35 * ease(p * 4) : 0.15 + 0.75 * ease((p - 0.5) * 4);
});
const width = $derived(
	[
		WIDE,
		WIDE + (NARROW - WIDE) * ease(part.progress),
		NARROW,
		NARROW + (WIDE - NARROW) * ease(part.progress),
	][part.index],
);
/** How many flicks have passed the pin, so the wave keeps moving smoothly as it speeds up */
const flicks = $derived.by(() => {
	const seconds = part.elapsed / 1000;
	const [slow, speeding, fast] = PARTS.map((length) => length / 1000);
	if (part.index === 0) return SLOW * seconds;
	let total = SLOW * slow;
	if (part.index === 1)
		return (
			total + SLOW * seconds + ((FAST - SLOW) * seconds ** 2) / (2 * speeding)
		);
	total += ((SLOW + FAST) / 2) * speeding;
	if (part.index === 2) return total + FAST * seconds;
	return total + FAST * fast + FAST * seconds;
});

const onAt = (flick: number) => flick % 1 < duty;

// The line: on for the first `duty` of every flick, drawn from the pin leftwards.
const wave = $derived.by(() => {
	const xOf = (flick: number) => PIN - (flick - flicks) * width;
	const last = flicks + (PIN - LEFT) / width;
	let path = `M${PIN} ${onAt(flicks) ? ON : OFF}`;
	for (let flick = Math.floor(flicks); flick <= last; flick++) {
		for (const [edge, y] of [
			[flick, ON],
			[flick + duty, OFF],
		]) {
			if (edge <= flicks || edge >= last) continue;
			path += ` H${xOf(edge)} V${y}`;
		}
	}
	return `${path} H${LEFT}`;
});

// Slow flicks are seen one by one; fast ones blur into their average.
const blur = $derived(
	[0, ease(part.progress * 2), 1, 1 - part.progress][part.index],
);
const brightness = $derived((onAt(flicks) ? 1 : 0) * (1 - blur) + duty * blur);

$effect(() => {
	step = [0, 1, 2, 0][part.index];
});
</script>

<svg viewBox="0 0 352 140" role="img" aria-label={label} class="sensor-art block w-full">
	<path d={wave} class="thin dominant" stroke-width="4" />

	<!-- The pin, and the LED it drives -->
	<path d="M{PIN} 70 H260" class="thin" stroke-width="4" />
	<circle cx={PIN} cy="70" r="6" class="chip" />
	<circle cx="282" cy="70" r="24" class="white line" />
	<circle cx="282" cy="70" r="22" fill="var(--chart-3)" opacity={brightness} />
</svg>

<Readout
	items={[
		{ icon: faLightbulb, text: `${Math.round(duty * 100)} %` },
		{ icon: faWaveSquare, text: String(Math.round(duty * 255)), strong: true },
	]}
/>
