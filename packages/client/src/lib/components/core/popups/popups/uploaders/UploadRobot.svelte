<script lang="ts" module>
export type UploadScene =
	| "connecting"
	| "compiling"
	| "ready"
	| "uploading"
	| "done"
	| "error";
</script>

<script lang="ts">
/**
 * The upload, acted out: a laptop with the student's blocks, a USB cable and a
 * Leaphy Starling. Each upload step gets one clear motion:
 * - connecting: the plug pushes into the robot's port
 * - compiling: the blocks on the laptop turn into lines of code
 * - ready: the robot wakes up and looks at the cable
 * - uploading: little packets travel along the cable into the robot
 * - done: the robot hops, smiles, and a star draws itself
 * - error: the plug falls out and the robot looks worried
 *
 * Sticker style from DESIGN.md section 10: flat fills, one 4px ink outline,
 * rounded joins, palette colours only. Decorative: the popup's title says
 * what is happening in words.
 */
interface Props {
	scene: UploadScene;
	/** For the error scene: did the code fail to build, the robot fail to answer, or the internet drop? */
	cause?: "code" | "robot" | "offline";
	class?: string;
}
const { scene, cause = "robot", class: className = "" }: Props = $props();

// SMIL motion doesn't follow the CSS reduced-motion rule, so check it here.
const reduceMotion =
	typeof matchMedia !== "undefined" &&
	matchMedia("(prefers-reduced-motion: reduce)").matches;

const CABLE = "M146 146 C 178 146, 166 176, 190 172 C 204 170, 202 147, 214 147";
</script>

<svg
	viewBox="0 0 360 200"
	class="upload-robot scene-{scene} cause-{cause} {className}"
	aria-hidden="true"
	focusable="false"
>
	<!-- Ground -->
	<ellipse cx="82" cy="160" rx="66" ry="5" class="ground" />
	<ellipse cx="290" cy="184" rx="74" ry="5" class="ground robot-ground" />

	<!-- Laptop -->
	<g class="laptop">
		<rect x="28" y="62" width="108" height="76" rx="10" class="fill-white line" />
		<rect x="38" y="72" width="88" height="56" rx="4" class="screen" />
		<g class="blocks">
			<path d="M46 80 h10 l3 3 h6 l3 -3 h22 a4 4 0 0 1 4 4 v6 a4 4 0 0 1 -4 4 h-40 a4 4 0 0 1 -4 -4 v-6 a4 4 0 0 1 4 -4 z" class="fill-dominant" />
			<path d="M54 98 h10 l3 3 h6 l3 -3 h26 a4 4 0 0 1 4 4 v6 a4 4 0 0 1 -4 4 h-44 a4 4 0 0 1 -4 -4 v-6 a4 4 0 0 1 4 -4 z" class="fill-accent" />
			<path d="M46 116 h10 l3 3 h6 l3 -3 h10 a4 4 0 0 1 4 4 v2 a4 4 0 0 1 -4 4 h-28 a4 4 0 0 1 -4 -4 v-2 a4 4 0 0 1 4 -4 z" class="fill-dominant" />
		</g>
		<g class="code">
			<rect x="46" y="80" width="30" height="6" rx="3" class="code-line" style="--i: 0" />
			<rect x="54" y="92" width="54" height="6" rx="3" class="code-line accent" style="--i: 1" />
			<rect x="54" y="104" width="38" height="6" rx="3" class="code-line" style="--i: 2" />
			<rect x="46" y="116" width="20" height="6" rx="3" class="code-line" style="--i: 3" />
		</g>
		<!-- A block that doesn't fit, for code errors -->
		<g class="bad-block">
			<rect x="52" y="97" width="56" height="16" rx="5" class="bad-outline" />
			<circle cx="112" cy="84" r="10" class="fill-danger line-thin" />
			<path d="M112 79 v5 M112 88 v0.5" class="bang" />
		</g>
		<g class="tick">
			<circle cx="82" cy="100" r="18" class="fill-dominant" />
			<path d="M73 100 l6 6 l12 -13" class="tick-mark" pathLength="1" />
		</g>
		<rect x="16" y="138" width="132" height="12" rx="6" class="fill-white line" />
	</g>

	<!-- Cable and plug -->
	<path d={CABLE} class="cable-outline" />
	<path d={CABLE} class="cable" />
	{#if scene === "uploading" && !reduceMotion}
		{#each [0, 1, 2] as i}
			<rect x="-5" y="-5" width="10" height="10" rx="3" class="packet" class:fill-accent={i === 1} class:fill-dominant={i !== 1}>
				<animateMotion dur="1.5s" repeatCount="indefinite" begin="{i * 0.5}s" path={CABLE} rotate="auto" keyPoints="0;1" keyTimes="0;1" calcMode="linear" />
			</rect>
		{/each}
	{/if}
	<g class="plug">
		<rect x="200" y="140" width="22" height="14" rx="4" class="fill-ink line" />
		<rect x="220" y="143" width="8" height="8" rx="1" class="fill-white line-thin" />
	</g>
	<g class="sparks">
		<path d="M218 128 l4 -8 l2 6 l4 -8" class="spark" />
		<path d="M212 166 l-6 6 l5 1 l-6 6" class="spark" />
	</g>

	<!-- Robot -->
	<g class="robot">
		<!-- Wires: outlined double strokes, like the real jumper wires -->
		<g class="wire wire-a">
			<path d="M256 88 C 256 50, 290 50, 290 88" class="wire-outline" />
			<path d="M256 88 C 256 50, 290 50, 290 88" class="wire-fill ink" />
		</g>
		<g class="wire wire-b">
			<path d="M290 88 C 290 40, 324 40, 324 88" class="wire-outline" />
			<path d="M290 88 C 290 40, 324 40, 324 88" class="wire-fill dominant" />
		</g>
		<rect x="249" y="80" width="14" height="14" rx="3" class="fill-white line" />
		<rect x="283" y="80" width="14" height="14" rx="3" class="fill-white line" />
		<rect x="317" y="80" width="14" height="14" rx="3" class="fill-white line" />

		<rect x="242" y="100" width="96" height="66" rx="6" class="fill-ink line" />
		<rect x="230" y="100" width="14" height="66" class="fill-white line" />
		<rect x="336" y="100" width="14" height="66" class="fill-white line" />
		<rect x="222" y="92" width="136" height="12" rx="6" class="fill-white line" />
		<rect x="222" y="162" width="136" height="12" rx="6" class="fill-white line" />
		<rect x="236" y="174" width="16" height="9" rx="3" class="fill-ink" />
		<rect x="328" y="174" width="16" height="9" rx="3" class="fill-ink" />

		<!-- Status light: off until the robot is ready, blinks while it receives -->
		<circle cx="290" cy="157" r="4" class="led" />

		<!-- Ultrasonic eyes -->
		<g class="eyes">
			<g class="eye">
				<circle cx="271" cy="133" r="18" class="fill-white line" />
				<g class="iris"><circle cx="271" cy="133" r="9.5" class="fill-dominant" /><circle cx="267.5" cy="129.5" r="3.2" class="fill-white" /></g>
			</g>
			<g class="eye">
				<circle cx="309" cy="133" r="18" class="fill-white line" />
				<g class="iris"><circle cx="309" cy="133" r="9.5" class="fill-dominant" /><circle cx="305.5" cy="129.5" r="3.2" class="fill-white" /></g>
			</g>
		</g>
		<g class="happy-eyes">
			<path d="M259 137 q12 -16 24 0" class="happy" />
			<path d="M297 137 q12 -16 24 0" class="happy" />
		</g>
		<g class="brows">
			<path d="M259 113 l18 -6" class="brow" />
			<path d="M321 113 l-18 -6" class="brow" />
		</g>
	</g>

	<!-- A hand-drawn star for a finished upload -->
	<path
		class="star"
		pathLength="1"
		d="M196 22 l5.6 11.6 l12.6 1.6 l-9.3 8.8 l2.4 12.5 l-11.3 -6.2 l-11.3 6.2 l2.4 -12.5 l-9.3 -8.8 l12.6 -1.6 z"
	/>
</svg>

<style>
	.upload-robot {
		--ol: var(--ink);
		--body: #1f3642;
		display: block;
		width: 100%;
		height: auto;
		overflow: visible;
	}

	/* ---------- Paint ---------- */
	.line,
	.line-thin {
		stroke: var(--ol);
		stroke-width: 4;
		stroke-linejoin: round;
		stroke-linecap: round;
		fill-rule: nonzero;
	}
	.line-thin {
		stroke-width: 2.5;
	}
	.fill-white {
		fill: #fff;
	}
	.fill-ink {
		fill: var(--body);
	}
	.fill-dominant {
		fill: var(--dominant);
	}
	.fill-accent {
		fill: var(--brand-accent);
	}
	.ground {
		fill: var(--line);
	}
	.screen {
		fill: color-mix(in srgb, var(--dominant) 10%, #fff);
	}
	.code-line {
		fill: color-mix(in srgb, #1f3642 55%, #fff);
	}
	.code-line.accent {
		fill: var(--dominant);
	}
	.tick-mark {
		fill: none;
		stroke: #fff;
		stroke-width: 5;
		stroke-linecap: round;
		stroke-linejoin: round;
	}
	.cable-outline,
	.cable {
		fill: none;
		stroke-linecap: round;
	}
	.cable-outline {
		stroke: var(--ol);
		stroke-width: 9;
	}
	.cable {
		stroke: #fff;
		stroke-width: 3;
	}
	.packet {
		stroke: var(--ol);
		stroke-width: 2.5;
	}
	.wire-outline,
	.wire-fill {
		fill: none;
		stroke-linecap: round;
	}
	.wire-outline {
		stroke: var(--ol);
		stroke-width: 10;
	}
	.wire-fill {
		stroke-width: 4;
	}
	.wire-fill.ink {
		stroke: #fff;
	}
	.wire-fill.dominant {
		stroke: var(--dominant);
	}
	.happy,
	.brow {
		fill: none;
		stroke: #fff;
		stroke-width: 5;
		stroke-linecap: round;
	}
	.spark {
		fill: none;
		stroke: var(--ol);
		stroke-width: 3.5;
		stroke-linecap: round;
		stroke-linejoin: round;
	}
	.fill-danger {
		fill: var(--danger);
	}
	.bad-outline {
		fill: none;
		stroke: var(--danger);
		stroke-width: 3;
		stroke-dasharray: 5 4;
	}
	.bang {
		stroke: #fff;
		stroke-width: 3;
		stroke-linecap: round;
	}
	.led {
		fill: color-mix(in srgb, #fff 30%, var(--body));
		transition: fill 200ms ease-out;
	}
	.scene-ready .led,
	.scene-done .led {
		fill: var(--brand-accent);
	}
	.scene-uploading .led {
		animation: led-blink 0.4s steps(1) infinite;
	}
	.scene-error .led {
		fill: var(--danger);
	}
	@keyframes led-blink {
		0% {
			fill: var(--brand-accent);
		}
		50% {
			fill: color-mix(in srgb, #fff 30%, var(--body));
		}
	}
	.star {
		fill: var(--brand-accent);
		stroke: var(--ol);
		stroke-width: 4;
		stroke-linejoin: round;
	}

	/* ---------- Parts that only show in some scenes ---------- */
	.code,
	.tick,
	.bad-block,
	.happy-eyes,
	.brows,
	.sparks,
	.star {
		opacity: 0;
	}
	.eye,
	.iris,
	.plug,
	.robot,
	.wire,
	.blocks,
	.code-line,
	.star,
	.bad-block,
	.tick {
		transform-box: fill-box;
		transform-origin: center;
		transition:
			transform 300ms cubic-bezier(0.34, 1.56, 0.64, 1),
			opacity 200ms ease-out;
	}
	.robot {
		transform-box: view-box;
		transform-origin: 290px 184px;
	}
	.wire {
		transform-origin: center bottom;
	}

	/* Idle blink, in every scene where the eyes are open */
	.eye {
		animation: blink 4.5s infinite;
	}
	.eye + .eye {
		animation-delay: 80ms;
	}
	@keyframes blink {
		0%,
		94%,
		100% {
			transform: scaleY(1);
		}
		97% {
			transform: scaleY(0.12);
		}
	}

	/* ---------- connecting: the plug pushes into the port ---------- */
	.scene-connecting .plug {
		animation: plug-in 1.6s ease-in-out infinite;
	}
	.scene-connecting .iris {
		transform: translate(-5px, 4px);
	}
	@keyframes plug-in {
		0%,
		100% {
			transform: translateX(-10px);
		}
		45%,
		60% {
			transform: translateX(0);
		}
	}

	/* ---------- compiling: blocks turn into code ---------- */
	.scene-compiling .blocks {
		animation: blocks-out 2.4s ease-in-out infinite;
	}
	.scene-compiling .code {
		opacity: 1;
	}
	.scene-compiling .code-line {
		transform-origin: left center;
		animation: type-in 2.4s ease-out infinite;
		animation-delay: calc(var(--i) * 120ms);
	}
	.scene-compiling .iris {
		transform: translate(-6px, -1px);
	}
	@keyframes blocks-out {
		0%,
		15% {
			opacity: 1;
			transform: none;
		}
		35%,
		85% {
			opacity: 0;
			transform: translateX(8px) scale(0.9);
		}
		100% {
			opacity: 1;
			transform: none;
		}
	}
	@keyframes type-in {
		0%,
		30% {
			transform: scaleX(0);
		}
		45%,
		85% {
			transform: scaleX(1);
		}
		100% {
			transform: scaleX(0);
		}
	}

	/* ---------- ready: the robot wakes up and checks the cable ---------- */
	.scene-ready .code {
		opacity: 1;
	}
	.scene-ready .blocks {
		opacity: 0;
	}
	.scene-ready .robot {
		animation: wake 1.8s ease-in-out infinite;
	}
	.scene-ready .iris {
		animation: look 1.8s ease-in-out infinite;
	}
	@keyframes wake {
		0%,
		100% {
			transform: translateY(0);
		}
		30% {
			transform: translateY(-3px);
		}
	}
	@keyframes look {
		0%,
		100% {
			transform: translate(-5px, 4px);
		}
		50% {
			transform: translate(3px, 0);
		}
	}

	/* ---------- uploading: packets travel, wires wiggle ---------- */
	.scene-uploading .code {
		opacity: 1;
	}
	.scene-uploading .blocks {
		opacity: 0;
	}
	.scene-uploading .wire-a {
		animation: wiggle 0.75s ease-in-out infinite alternate;
	}
	.scene-uploading .wire-b {
		animation: wiggle 0.75s ease-in-out infinite alternate-reverse;
	}
	.scene-uploading .iris {
		animation: pulse 0.75s ease-in-out infinite alternate;
	}
	@keyframes wiggle {
		from {
			transform: rotate(-4deg);
		}
		to {
			transform: rotate(4deg);
		}
	}
	@keyframes pulse {
		from {
			transform: scale(1);
		}
		to {
			transform: scale(0.82);
		}
	}

	/* ---------- done: hop, smile, star ---------- */
	.scene-done .blocks,
	.scene-done .eyes {
		opacity: 0;
	}
	.scene-done .eye {
		animation: none;
	}
	.scene-done .tick,
	.scene-done .happy-eyes,
	.scene-done .star {
		opacity: 1;
	}
	.scene-done .tick {
		animation: pop 400ms cubic-bezier(0.34, 1.56, 0.64, 1) both;
	}
	.scene-done .tick-mark {
		stroke-dasharray: 1;
		animation: draw 350ms ease-out 250ms both;
	}
	.scene-done .robot {
		animation: hop 700ms cubic-bezier(0.34, 1.4, 0.64, 1) both;
	}
	.scene-done .star {
		stroke-dasharray: 1;
		animation:
			draw 500ms ease-out 350ms both,
			star-fill 200ms ease-out 800ms both,
			wiggle-star 4s ease-in-out 1.4s infinite;
	}
	@keyframes pop {
		from {
			transform: scale(0.4);
		}
		to {
			transform: scale(1);
		}
	}
	@keyframes draw {
		from {
			stroke-dashoffset: 1;
		}
		to {
			stroke-dashoffset: 0;
		}
	}
	@keyframes star-fill {
		from {
			fill: transparent;
		}
	}
	@keyframes hop {
		0% {
			transform: translateY(0) scale(1, 1);
		}
		20% {
			transform: translateY(2px) scale(1.04, 0.95);
		}
		50% {
			transform: translateY(-14px) scale(0.98, 1.03);
		}
		80% {
			transform: translateY(0) scale(1.02, 0.98);
		}
		100% {
			transform: translateY(0) scale(1, 1);
		}
	}
	@keyframes wiggle-star {
		0%,
		88%,
		100% {
			transform: rotate(0);
		}
		92% {
			transform: rotate(-12deg);
		}
		96% {
			transform: rotate(10deg);
		}
	}

	/* ---------- error: plug falls out, robot worries ---------- */
	.scene-error .blocks {
		opacity: 1;
	}
	.scene-error.cause-robot .plug {
		transform: translate(-12px, 22px) rotate(-28deg);
	}
	.scene-error.cause-robot .sparks,
	.scene-error .brows,
	.scene-error.cause-code .bad-block {
		opacity: 1;
	}
	.scene-error.cause-code .bad-block {
		animation: pop 400ms cubic-bezier(0.34, 1.56, 0.64, 1) both;
	}
	.scene-error.cause-code .iris {
		transform: translate(-6px, 0) scale(0.85);
	}
	.scene-error .sparks {
		animation: flicker 1.2s steps(2, jump-none) 3;
	}
	.scene-error .iris {
		transform: translate(-4px, 5px) scale(0.85);
	}
	.scene-error .robot {
		transform: rotate(-3deg) translateY(1px);
	}
	@keyframes flicker {
		50% {
			opacity: 0.2;
		}
	}
</style>
