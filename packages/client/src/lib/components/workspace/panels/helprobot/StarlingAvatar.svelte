<script lang="ts" module>
/** idle: calm, blinks now and then. thinking: waiting for an answer. talking: an answer is streaming in. celebrating: the student finished a step. */
export type Mood = "idle" | "thinking" | "talking" | "celebrating";
</script>

<script lang="ts">
interface Props {
	mood?: Mood;
	/** Rendered width and height in px */
	size?: number;
}

let { mood = "idle", size = 40 }: Props = $props();

let svg: SVGSVGElement | undefined = $state();

// When the mood changes, the old CSS animation is dropped mid-pose. Capture
// each moving part's current transform just before the DOM updates, then ease
// it back to rest so nothing jumps. The new mood's animations start after a
// matching delay (see --settle in the styles).
let captured: [Element, string][] = [];

$effect.pre(() => {
	mood;
	if (!svg) return;
	captured = [...svg.querySelectorAll("[data-part]")].map((el) => [
		el,
		getComputedStyle(el).transform,
	]);
});

$effect(() => {
	mood;
	const parts = captured;
	captured = [];
	if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
	for (const [el, from] of parts) {
		if (from === "none" || !el.isConnected) continue;
		el.animate([{ transform: from }, { transform: "none" }], {
			duration: 200,
			easing: "ease-out",
		});
	}
});

// The two jumper wires on top of the robot, as in StickerStarling
const plugs = [18, 32, 46];
const wireA = "M18 24 C17 11, 33 11, 32 24";
const wireB = "M32 24 C31 5, 47 5, 46 24";
</script>

<!--
	The Leaphy Starling robot as a character: the two round ultrasonic sensor
	"eyes" are its eyes, the jumper wires its hair, the status LED its mouth.
	Drawn like StickerStarling: flat fills and one confident outline.
-->
<svg
	bind:this={svg}
	class="sr-avatar sr-mood-{mood}"
	width={size}
	height={size}
	viewBox="0 0 64 64"
	aria-hidden="true"
	focusable="false"
>
	<g class="sr-bot" data-part>
		<!-- Rim pass: the silhouette drawn wide in the line colour, so one
		     outline wraps the whole robot (cream on the dark theme). -->
		<g class="sr-rim">
			<g class="sr-wires" data-part>
				<path d={wireA} />
				<path d={wireB} />
			</g>
			{#each plugs as px (px)}
				<rect x={px - 2.5} y="21" width="5" height="5" rx="1.2" />
			{/each}
			<rect x="6" y="28" width="52" height="24" />
			<rect x="3" y="25.5" width="58" height="5.5" rx="2.75" />
			<rect x="3" y="50" width="58" height="5.5" rx="2.75" />
			<rect x="8" y="54" width="6" height="5" rx="1.5" />
			<rect x="50" y="54" width="6" height="5" rx="1.5" />
		</g>

		<g class="sr-parts">
			<g class="sr-wires" data-part>
				<path class="sr-casing" d={wireA} />
				<path class="sr-wire sr-wire-a" d={wireA} />
				<path class="sr-casing" d={wireB} />
				<path class="sr-wire sr-wire-b" d={wireB} />
			</g>
			{#each plugs as px (px)}
				<rect class="sr-dark" x={px - 2.5} y="21" width="5" height="5" rx="1.2" />
			{/each}

			<rect class="sr-dark sr-flat" x="8" y="54" width="6" height="5" rx="1.5" />
			<rect class="sr-dark sr-flat" x="50" y="54" width="6" height="5" rx="1.5" />
			<rect class="sr-dark" x="10" y="28" width="44" height="23" />
			<rect class="sr-white" x="6" y="28" width="5" height="23" />
			<rect class="sr-white" x="53" y="28" width="5" height="23" />
			<rect class="sr-white" x="3" y="25.5" width="58" height="5.5" rx="2.75" />
			<rect class="sr-white" x="3" y="50" width="58" height="5.5" rx="2.75" />

			{#if mood === "celebrating"}
				<path class="sr-happy" d="M16 42 q6 -9 12 0" />
				<path class="sr-happy" d="M36 42 q6 -9 12 0" />
				<path class="sr-smile" d="M29 45.4 q3 3 6 0" />
			{:else}
				{#each [22, 42] as cx (cx)}
					<g class="sr-eye" data-part>
						<circle class="sr-white" {cx} cy="40" r="8.6" />
						<g class="sr-pupil" data-part>
							<circle class="sr-iris" {cx} cy="40" r="5" />
							<circle class="sr-glint" cx={cx - 1.9} cy="38.1" r="1.7" />
						</g>
					</g>
				{/each}
				<rect class="sr-mouth" data-part x="29.5" y="45.6" width="5" height="2.4" rx="1.2" />
			{/if}
		</g>
	</g>
</svg>

<style>
	.sr-avatar {
		/* The outer rim uses --ink: ink on the light theme, cream on the dark
		   one, so the robot never sinks into a dark panel. Lines inside the
		   silhouette stay ink in both themes, like one sticker. */
		--sr-line: var(--ink, #1f3642);
		--sr-inner: #1f3642;
		--sr-body: #1f3642;
		--sr-white: #ffffff;
		--sr-iris: var(--dominant, #06778f);
		--sr-wire: var(--dominant, #06778f);
		--sr-led: var(--brand-accent, #32a5a9);
		--sr-w: 2.4px;
		--settle: 0.2s;
		display: block;
		flex: none;
		overflow: visible;
	}

	.sr-rim {
		fill: var(--sr-line);
		stroke: var(--sr-line);
		stroke-width: calc(var(--sr-w) * 2);
		stroke-linejoin: round;
		stroke-linecap: round;
	}
	.sr-rim .sr-wires path {
		fill: none;
		stroke-width: calc(3.6px + var(--sr-w) * 1.6);
	}

	.sr-parts :is(rect, circle) {
		stroke: var(--sr-inner);
		stroke-width: 1.8px;
		stroke-linejoin: round;
	}
	.sr-parts .sr-flat {
		stroke: none;
	}

	.sr-white {
		fill: var(--sr-white);
	}
	.sr-dark {
		fill: var(--sr-body);
	}

	.sr-wire,
	.sr-casing {
		fill: none;
		stroke-linecap: round;
	}
	.sr-wire {
		stroke-width: 2.2px;
	}
	.sr-casing {
		stroke: var(--sr-inner);
		stroke-width: 3.6px;
	}
	.sr-wire-a {
		stroke: var(--sr-white);
	}
	.sr-wire-b {
		stroke: var(--sr-wire);
	}

	.sr-parts .sr-iris {
		fill: var(--sr-iris);
		stroke: none;
	}
	.sr-parts .sr-glint {
		fill: #ffffff;
		stroke: none;
	}
	.sr-parts .sr-mouth {
		fill: var(--sr-led);
		stroke: none;
	}

	.sr-happy,
	.sr-smile {
		fill: none;
		stroke-linecap: round;
		stroke-linejoin: round;
	}
	.sr-happy {
		stroke: var(--sr-white);
		stroke-width: 3.2px;
	}
	.sr-smile {
		stroke: var(--sr-led);
		stroke-width: 2.2px;
	}

	/* Pivots, in each part's own box */
	[data-part] {
		transform-box: fill-box;
	}
	.sr-bot {
		transform-origin: 50% 100%;
	}
	.sr-wires {
		transform-origin: 50% 100%;
	}
	.sr-eye,
	.sr-pupil,
	.sr-mouth {
		transform-origin: 50% 50%;
	}

	@media (prefers-reduced-motion: no-preference) {
		.sr-mood-idle .sr-eye {
			animation: sr-blink 4.2s ease-in-out 1.2s infinite;
		}

		.sr-mood-thinking .sr-bot {
			animation: sr-tilt 3.2s ease-in-out var(--settle) infinite;
		}
		.sr-mood-thinking .sr-pupil {
			animation: sr-glance 3.2s ease-in-out var(--settle) infinite;
		}
		.sr-mood-thinking .sr-wires {
			animation: sr-sway 1.6s ease-in-out var(--settle) infinite;
		}

		.sr-mood-talking .sr-mouth {
			animation: sr-chatter 0.9s ease-in-out var(--settle) infinite;
		}
		.sr-mood-talking .sr-bot {
			animation: sr-bob 0.9s ease-in-out var(--settle) infinite;
		}

		.sr-mood-celebrating .sr-bot {
			animation: sr-hop 1.1s ease-out var(--settle) 1 both;
		}
		.sr-mood-celebrating .sr-wires {
			animation: sr-bounce 1.1s ease-in-out var(--settle) 1 both;
		}
	}

	/* No motion: show the mood as a still pose */
	@media (prefers-reduced-motion: reduce) {
		.sr-mood-thinking .sr-bot {
			transform: rotate(-5deg);
		}
		.sr-mood-thinking .sr-pupil {
			transform: translate(1.6px, -2.2px);
		}
		.sr-mood-talking .sr-mouth {
			transform: scale(1.1, 1.6);
		}
	}

	@keyframes sr-blink {
		0%,
		92%,
		100% {
			transform: scaleY(1);
		}
		95% {
			transform: scaleY(0.1);
		}
	}

	@keyframes sr-tilt {
		0%,
		100% {
			transform: rotate(0deg);
		}
		30%,
		65% {
			transform: rotate(-5deg);
		}
	}

	@keyframes sr-glance {
		0%,
		12%,
		88%,
		100% {
			transform: translate(0, 0);
		}
		32%,
		65% {
			transform: translate(1.6px, -2.2px);
		}
	}

	@keyframes sr-sway {
		0%,
		100% {
			transform: skewX(0deg);
		}
		25% {
			transform: skewX(5deg);
		}
		75% {
			transform: skewX(-5deg);
		}
	}

	@keyframes sr-chatter {
		0%,
		100% {
			transform: scale(1, 1);
		}
		15% {
			transform: scale(1.1, 1.9);
		}
		30% {
			transform: scale(1, 1.1);
		}
		45% {
			transform: scale(1.15, 2.1);
		}
		60% {
			transform: scale(1, 1.2);
		}
		78% {
			transform: scale(1.05, 1.6);
		}
	}

	@keyframes sr-bob {
		0%,
		50%,
		100% {
			transform: translateY(0);
		}
		25%,
		75% {
			transform: translateY(-0.8px);
		}
	}

	@keyframes sr-hop {
		0% {
			transform: translateY(0) scale(1, 1);
		}
		8% {
			transform: translateY(0) scale(1.06, 0.9);
		}
		22% {
			transform: translateY(-9px) scale(0.97, 1.04);
		}
		36% {
			transform: translateY(0) scale(1.04, 0.95);
		}
		50% {
			transform: translateY(-6px) scale(0.98, 1.03);
		}
		64% {
			transform: translateY(0) scale(1.02, 0.98);
		}
		78%,
		100% {
			transform: translateY(0) scale(1, 1);
		}
	}

	@keyframes sr-bounce {
		0%,
		8%,
		78%,
		100% {
			transform: skewX(0deg) scaleY(1);
		}
		22% {
			transform: skewX(-4deg) scaleY(0.88);
		}
		36% {
			transform: skewX(3deg) scaleY(1.08);
		}
		50% {
			transform: skewX(-3deg) scaleY(0.92);
		}
		64% {
			transform: skewX(2deg) scaleY(1.04);
		}
	}
</style>
