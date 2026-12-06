<svelte:options namespace="svg" />

<script lang="ts">
/**
 * The Leaphy Starling in the sticker style of the upload robot (DESIGN.md
 * section 10): flat fills, one ink outline, rounded joins. Static, so it can
 * sit in app UI. The drawing is 136 x 146 units before scaling, with its
 * top-left at (x, y).
 */
interface Props {
	x?: number;
	y?: number;
	scale?: number;
	/** Where the robot looks, or a happy face */
	eyes?: "ahead" | "right" | "left" | "happy";
	/** Colour of the second jumper wire */
	wire?: string;
}
const {
	x = 0,
	y = 0,
	scale = 1,
	eyes = "ahead",
	wire = "var(--dominant)",
}: Props = $props();

const look = $derived(
	{ ahead: [0, 0], right: [4, 1], left: [-4, 1], happy: [0, 0] }[eyes],
);
</script>

<g class="starling" transform="translate({x} {y}) scale({scale}) translate(-222 -38)">
	<path d="M256 88 C 256 50, 290 50, 290 88" class="wire-outline" />
	<path d="M256 88 C 256 50, 290 50, 290 88" class="wire white" />
	<path d="M290 88 C 290 40, 324 40, 324 88" class="wire-outline" />
	<path d="M290 88 C 290 40, 324 40, 324 88" class="wire" style:stroke={wire} />
	<rect x="249" y="80" width="14" height="14" rx="3" class="white line" />
	<rect x="283" y="80" width="14" height="14" rx="3" class="white line" />
	<rect x="317" y="80" width="14" height="14" rx="3" class="white line" />

	<rect x="242" y="100" width="96" height="66" rx="6" class="body line" />
	<rect x="230" y="100" width="14" height="66" class="white line" />
	<rect x="336" y="100" width="14" height="66" class="white line" />
	<rect x="222" y="92" width="136" height="12" rx="6" class="white line" />
	<rect x="222" y="162" width="136" height="12" rx="6" class="white line" />
	<rect x="236" y="174" width="16" height="9" rx="3" class="body" />
	<rect x="328" y="174" width="16" height="9" rx="3" class="body" />
	<circle cx="290" cy="157" r="4" class="led" />

	{#if eyes === "happy"}
		<path d="M259 137 q12 -16 24 0" class="happy" />
		<path d="M297 137 q12 -16 24 0" class="happy" />
	{:else}
		{#each [271, 309] as cx}
			<circle {cx} cy="133" r="18" class="white line" />
			<circle cx={cx + look[0]} cy={133 + look[1]} r="9.5" class="iris" />
			<circle cx={cx + look[0] - 3.5} cy={133 + look[1] - 3.5} r="3.2" class="white" />
		{/each}
	{/if}
</g>

<style>
	.starling {
		--body: #1f3642;
	}
	.line {
		stroke: var(--ink);
		stroke-width: 4;
		stroke-linejoin: round;
	}
	.white {
		fill: #fff;
	}
	.body {
		fill: var(--body);
	}
	.iris {
		fill: var(--dominant);
	}
	.led {
		fill: var(--brand-accent);
	}
	.wire-outline,
	.wire {
		fill: none;
		stroke-linecap: round;
	}
	.wire-outline {
		stroke: var(--ink);
		stroke-width: 10;
	}
	.wire {
		stroke-width: 4;
	}
	.wire.white {
		stroke: #fff;
	}
	.happy {
		fill: none;
		stroke: #fff;
		stroke-width: 5;
		stroke-linecap: round;
	}
</style>
