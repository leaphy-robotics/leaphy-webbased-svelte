<script lang="ts">
/**
 * Banner art for the extensions screen, in the sticker style of the upload
 * robot: a Starling next to what the extension adds, flat fills and one ink
 * outline, on a soft tint of the extension's block colour.
 */
import StickerStarling from "./StickerStarling.svelte";

interface Props {
	/** Extension id (e.g. "l_lists") or "connect" for the connect-robot illustration */
	id: string;
	/** Category colour of the extension, as a hex colour */
	color: string;
	/** Render without colour, used for incompatible extensions */
	muted?: boolean;
}

const { id, color, muted = false }: Props = $props();

const tintBg = $derived(`color-mix(in srgb, ${color} 18%, #fff)`);
const tintGround = $derived(`color-mix(in srgb, ${color} 30%, #fff)`);

const mlLayers = [
	[62, 90, 118],
	[48, 76, 104, 132],
	[76, 104],
];
const keycaps = [
	{ x: 214, y: 62, pressed: true },
	{ x: 182, y: 98, pressed: false },
	{ x: 214, y: 98, pressed: false },
	{ x: 246, y: 98, pressed: false },
];
const wave = [14, 26, 38, 30, 44, 34, 22, 32, 18, 10];
</script>

{#if id === "connect"}
	<!-- Connect: a Starling plugged into a laptop -->
	<svg viewBox="0 0 360 150" class="banner block h-auto w-full" aria-hidden="true">
		<rect width="360" height="150" style:fill="color-mix(in srgb, var(--dominant) 9%, #fff)" />
		<ellipse cx="104" cy="134" rx="66" ry="5" class="ground-neutral" />
		<ellipse cx="262" cy="122" rx="70" ry="5" class="ground-neutral" />

		<path d="M150 112 C 176 112, 170 136, 196 132 C 210 130, 208 112, 222 112" class="cable-outline" />
		<path d="M150 112 C 176 112, 170 136, 196 132 C 210 130, 208 112, 222 112" class="cable" />
		<rect x="140" y="105" width="20" height="14" rx="4" class="ink line" />

		<StickerStarling x={44} y={10} scale={0.84} eyes="right" />

		<g transform="translate(214 36)">
			<rect width="100" height="70" rx="10" class="white line" />
			<rect x="9" y="9" width="82" height="52" rx="4" style:fill="color-mix(in srgb, var(--dominant) 10%, #fff)" />
			<circle cx="32" cy="35" r="12" style:fill="var(--dominant)" />
			<path d="M26 35 l4.5 4.5 l8 -9" class="tick" />
			<rect x="52" y="27" width="30" height="6" rx="3" style:fill="var(--dominant)" />
			<rect x="52" y="39" width="20" height="6" rx="3" class="faint" />
			<rect x="-12" y="70" width="124" height="12" rx="6" class="white line" />
		</g>
	</svg>
{:else}
	<svg
		viewBox="0 0 320 180"
		class="banner block h-auto w-full"
		style:filter={muted ? "grayscale(1)" : undefined}
		aria-hidden="true"
	>
		<rect width="320" height="180" style:fill={tintBg} />

		{#if id === "l_mesh"}
			<!-- Three Starlings talking to each other -->
			<g class="dash">
				<path d="M128 96 L196 64" />
				<path d="M128 116 L196 136" />
				<path d="M248 92 L248 112" />
			</g>
			<ellipse cx="78" cy="158" rx="54" ry="5" style:fill={tintGround} />
			<ellipse cx="248" cy="88" rx="38" ry="4" style:fill={tintGround} />
			<ellipse cx="248" cy="166" rx="38" ry="4" style:fill={tintGround} />
			<StickerStarling x={28} y={52} scale={0.72} eyes="right" wire={color} />
			<StickerStarling x={210} y={20} scale={0.5} eyes="left" wire={color} />
			<StickerStarling x={210} y={96} scale={0.5} eyes="happy" wire={color} />
		{:else}
			<ellipse cx="88" cy="160" rx="62" ry="5" style:fill={tintGround} />
			<StickerStarling x={30} y={36} scale={0.82} eyes={id === "l_operators" ? "happy" : "right"} wire={color} />
		{/if}

		{#if id === "l_lists"}
			<!-- An item dropping into a numbered list -->
			<path d="M150 104 C 168 104, 164 60, 180 60" class="dash" />
			{#each [0, 1, 2] as i}
				{@const y = 44 + i * 36}
				<rect x="184" {y} width="112" height="28" rx="8" class="white line-thin" />
				<rect x="191" y={y + 6} width="20" height="16" rx="4" style:fill={color} />
				<text x="201" y={y + 18} class="label white-text" text-anchor="middle">{i}</text>
				<rect x="219" y={y + 11} width={[54, 38, 62][i]} height="6" rx="3" class="faint" />
			{/each}
		{:else if id === "l_operators"}
			<!-- Calculating with numbers and text -->
			<rect x="178" y="50" width="118" height="36" rx="10" class="white line-thin" />
			<text x="237" y="74" class="sum" text-anchor="middle">3 + 4 <tspan style:fill={color}>= 7</tspan></text>
			<rect x="178" y="98" width="118" height="36" rx="10" class="white line-thin" />
			<text x="237" y="122" class="sum" text-anchor="middle">"Hi" + "!"</text>
		{:else if id === "l_ml"}
			<!-- Sensor data through a network to a recognised class -->
			<g transform="translate(196 0)">
				{#each mlLayers as layer, l}
					{#if l < mlLayers.length - 1}
						{#each layer as y1}
							{#each mlLayers[l + 1] as y2}
								<line x1={l * 40} y1={y1} x2={(l + 1) * 40} y2={y2} class="edge" />
							{/each}
						{/each}
					{/if}
				{/each}
				{#each mlLayers as layer, l}
					{#each layer as y, n}
						{#if l === mlLayers.length - 1 && n === 0}
							<circle cx={l * 40} cy={y} r="12" class="line-thin" style:fill={color} />
							<path d="M{l * 40 - 5} {y} l3.5 3.5 l6.5 -7.5" class="tick" />
						{:else}
							<circle cx={l * 40} cy={y} r="8" class="white line-thin" />
						{/if}
					{/each}
				{/each}
			</g>
			<path d="M150 104 C 170 104, 172 90, 186 90" class="dash" />
		{:else if id === "l_teachable_machine"}
			<!-- A recorded sound sorted into classes -->
			<rect x="176" y="40" width="122" height="62" rx="10" class="white line-thin" />
			{#each wave as h, i}
				<rect x={188 + i * 10.4} y={71 - h / 2} width="6" height={h} rx="3" style:fill={color} />
			{/each}
			<rect x="176" y="114" width="58" height="26" rx="13" class="line-thin" style:fill={color} />
			<rect x="190" y="124" width="30" height="6" rx="3" class="white" />
			<rect x="240" y="114" width="58" height="26" rx="13" class="white line-thin" />
			<rect x="254" y="124" width="30" height="6" rx="3" class="faint" />
		{:else if id === "l_ble"}
			<!-- Driving the robot with the arrow keys over bluetooth -->
			<g class="waves">
				<path d="M152 92 a12 12 0 0 1 0 20" />
				<path d="M160 84 a22 22 0 0 1 0 36" />
			</g>
			<rect x="276" y="30" width="26" height="26" rx="13" class="white line-thin" />
			<path d="M284 37 L295 48 L289.5 53 L289.5 33 L295 38 L284 49" class="bt" style:stroke={color} />
			<!-- Keycaps with a solid bottom edge, like the app's buttons -->
			{#each keycaps as key}
				<rect x={key.x} y={key.y + 4} width="30" height="30" rx="7" class="ink" />
				<rect x={key.x} y={key.y + (key.pressed ? 3 : 0)} width="30" height="30" rx="7" class="line-thin" style:fill={key.pressed ? color : "#fff"} />
			{/each}
			<path d="M229 72 L236 82 H222 Z" class="white" />
			<path d="M190 113 L201 106 V120 Z" class="ink" />
			<path d="M229 120 L236 110 H222 Z" class="ink" />
			<path d="M268 113 L257 106 V120 Z" class="ink" />
		{/if}
	</svg>
{/if}

<style>
	.banner {
		--body: #1f3642;
		font-family: var(--font-sans);
	}
	.line,
	.line-thin {
		stroke: var(--ink);
		stroke-linejoin: round;
	}
	.line {
		stroke-width: 4;
	}
	.line-thin {
		stroke-width: 3.5;
	}
	.white {
		fill: #fff;
	}
	.ink {
		fill: var(--body);
	}
	.faint {
		fill: color-mix(in srgb, #1f3642 30%, #fff);
	}
	.ground-neutral {
		fill: color-mix(in srgb, var(--dominant) 18%, #fff);
	}
	.dash {
		fill: none;
		stroke: var(--ink);
		stroke-width: 3;
		stroke-linecap: round;
		stroke-dasharray: 1 8;
	}
	.dash path {
		fill: none;
	}
	.edge {
		stroke: var(--ink);
		stroke-width: 2;
		stroke-opacity: 0.35;
	}
	.tick {
		fill: none;
		stroke: #fff;
		stroke-width: 3.5;
		stroke-linecap: round;
		stroke-linejoin: round;
	}
	.cable-outline,
	.cable {
		fill: none;
		stroke-linecap: round;
	}
	.cable-outline {
		stroke: var(--ink);
		stroke-width: 9;
	}
	.cable {
		stroke: #fff;
		stroke-width: 3;
	}
	.waves path {
		fill: none;
		stroke: var(--ink);
		stroke-width: 4;
		stroke-linecap: round;
	}
	.bt {
		fill: none;
		stroke-width: 2.6;
		stroke-linecap: round;
		stroke-linejoin: round;
	}
	.label {
		font-size: 11px;
		font-weight: 700;
	}
	.white-text {
		fill: #fff;
	}
	.sum {
		font-size: 16px;
		font-weight: 700;
		fill: #1f3642;
	}
</style>
