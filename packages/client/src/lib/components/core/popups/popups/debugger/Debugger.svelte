<script lang="ts">
import {
	faBug,
	faPuzzlePiece,
	faTowerBroadcast,
	faUpload,
} from "@fortawesome/free-solid-svg-icons";
import { arduino } from "@leaphy-robotics/leaphy-blocks";
import { serialization } from "blockly";
import { onMount, untrack } from "svelte";
import { _ } from "svelte-i18n";
import starling from "$assets/starling-svg.svg";
import ConnectBanner from "$components/app/ConnectBanner.svelte";
import SensorState from "$components/core/popups/popups/debugger/SensorState.svelte";
import Uploader from "$components/core/popups/popups/uploaders/Uploader.svelte";
import Windowed from "$components/core/popups/Windowed.svelte";
import DebuggingSerializer from "$domain/blockly/debugging.svelte";
import { Button } from "$lib/components/ui/button/index.js";
import { Icon } from "$lib/components/ui/icon/index.js";
import { Label } from "$lib/components/ui/label/index.js";
import { Switch } from "$lib/components/ui/switch/index.js";
import BlocklyState from "$state/blockly.svelte";
import PopupsState from "$state/popup.svelte";
import SerialState, { Prompt } from "$state/serial.svelte";
import { track } from "$state/utils";
import WorkspaceState, { Mode } from "$state/workspace.svelte";

let connected = $derived(!!SerialState.port);
// null until the running program announces what it reports, e.g. right after an upload
let debuggers = $derived(SerialState.log.debugger.debuggers);

// Keeps the off state readable: a solid grey track instead of a faint one.
// Written against bits-ui's data-state so it holds whatever the base switch does.
const switchClass =
	"data-[state=unchecked]:bg-muted-foreground data-[state=checked]:bg-primary [&[data-state=checked]>[data-slot=switch-thumb]]:translate-x-[calc(100%_-_4px)]";

let motorDebugger = $derived(
	SerialState.log.debugger.debuggers?.find((e) => e.type.type === "motors"),
);
let leftSpeed = $derived(motorDebugger?.values?.[0] || 0);
let rightSpeed = $derived(-motorDebugger?.values?.[1] || 0);

let distance = $derived(
	SerialState.log.debugger.debuggers?.find(
		(e) => e.type.simulation === "distance",
	)?.values?.[0] ?? 1313,
);

let leftLineSensor = $derived(
	SerialState.log.debugger.debuggers?.find(
		(e) => e.type.simulation === "left_line_sensor",
	)?.values?.[0] ?? 1,
);
let rightLineSensor = $derived(
	SerialState.log.debugger.debuggers?.find(
		(e) => e.type.simulation === "right_line_sensor",
	)?.values?.[0] ?? 1,
);

const WHEEL_BASE = 203.392682906;
const AXIS_OFFSET = 31.4487804847;
const MAX_SPEED = 4;
const CM_TO_PX = (343 / 138) * 10;

let backgroundX = $state(0);
let backgroundY = $state(0);
let robotRotation = $state(0);
let currentCurveOffset = $state(0);

let proximityFactor = $derived(Math.max(0, Math.min(1, (30 - distance) / 30)));
let proximityScale = $derived(distance > 30 ? 1 : 0.5 + proximityFactor * 0.5);
let sonarHeight = $derived(distance * CM_TO_PX);

async function connect() {
	if (SerialState.port) {
		await SerialState.reset();
		return;
	}

	await SerialState.connectWithFeedback(Prompt.MAYBE);
}

function uploadCode() {
	PopupsState.open({
		component: Uploader,
		dismissible: false,
		data: {
			getCode: async () => {
				if (WorkspaceState.Mode !== Mode.BLOCKS) {
					return WorkspaceState.code;
				}

				const cs = new CompressionStream("gzip");
				const stream = new Blob([
					JSON.stringify(serialization.workspaces.save(BlocklyState.workspace)),
				])
					.stream()
					.pipeThrough(cs);

				const compressedBlob = await new Response(stream).blob();
				const arrayBuffer = await compressedBlob.arrayBuffer();

				arduino.program = new Uint8Array(arrayBuffer);
				const code = arduino.workspaceToCode(BlocklyState.workspace);
				arduino.program = null;

				return code;
			},
		},
		allowInteraction: false,
	});
}

let firstRun = true;
$effect(() => {
	track(DebuggingSerializer.debugging);
	if (firstRun) {
		firstRun = false;
		return;
	}
	untrack(uploadCode);
});

function differentialDriveTick(leftSpeed: number, rightSpeed: number): void {
	const leftVelocity = (leftSpeed / 100) * MAX_SPEED;
	const rightVelocity = (rightSpeed / 100) * MAX_SPEED;
	const linearVelocity = (leftVelocity + rightVelocity) / 2;
	const angularVelocity = (rightVelocity - leftVelocity) / WHEEL_BASE;
	robotRotation += angularVelocity;
	robotRotation = Math.atan2(Math.sin(robotRotation), Math.cos(robotRotation));
	const dx =
		linearVelocity * Math.sin(robotRotation) +
		angularVelocity * AXIS_OFFSET * Math.cos(robotRotation);
	const dy =
		-linearVelocity * Math.cos(robotRotation) +
		angularVelocity * AXIS_OFFSET * Math.sin(robotRotation);
	backgroundX -=
		Math.cos(-robotRotation - Math.PI / 2) * Math.sqrt(dx ** 2 + dy ** 2);
	backgroundY -=
		Math.sin(-robotRotation - Math.PI / 2) * Math.sqrt(dx ** 2 + dy ** 2);

	let targetCurve = 0;
	if (leftLineSensor < 0.5 && rightLineSensor >= 0.5) {
		targetCurve = -250;
	} else if (rightLineSensor < 0.5 && leftLineSensor >= 0.5) {
		targetCurve = 250;
	} else if (leftLineSensor < 0.5 && rightLineSensor < 0.5) {
		targetCurve = 0;
	} else {
		targetCurve = 0;
	}

	currentCurveOffset += (targetCurve - currentCurveOffset) * 0.08;
}

onMount(() => {
	const interval = setInterval(
		() => differentialDriveTick(leftSpeed, rightSpeed),
		1000 / 60,
	);
	return () => clearInterval(interval);
});
</script>

<Windowed title={$_("DEBUGGER")}>
	{#snippet actions()}
		<div class="mr-2 flex items-center gap-2">
			<Label for="debugger-toggle" class="text-[13px] font-medium">
				{$_("DEBUGGING")}:
				<span class={DebuggingSerializer.debugging ? "text-success" : "text-muted-foreground"}>
					{DebuggingSerializer.debugging ? $_("SWITCH_ON") : $_("SWITCH_OFF")}
				</span>
			</Label>
			<Switch
				id="debugger-toggle"
				size="sm"
				class={switchClass}
				bind:checked={DebuggingSerializer.debugging}
			/>
		</div>
	{/snippet}
	{#if !connected}
		<ConnectBanner onconnect={connect} />
	{/if}
	<div class="viewport" class:near-mode={proximityFactor > 0}>
		{#if !DebuggingSerializer.debugging}
			<div class="debugging-off">
				<span class="flex size-12 items-center justify-center rounded-xl bg-surface-strong text-dominant" aria-hidden="true">
					<Icon icon={faBug} class="size-6" />
				</span>
				<div class="flex max-w-[48ch] flex-col gap-2">
					<h3 class="text-[20px]">{$_("DEBUGGING_OFF")}</h3>
					<p class="text-muted-foreground">{$_("DEBUGGING_OFF_DESC")}</p>
				</div>
				<Button variant={connected ? "default" : "outline"} onclick={() => { DebuggingSerializer.debugging = true; }}>{$_("ENABLE_DEBUGGING")}</Button>
			</div>
		{/if}
		<div
			class="playground"
			style:scale={proximityScale}
			style:translate={`0 ${proximityFactor > 0 ? sonarHeight * proximityScale / 2 : 0}px`}
			style:transform-origin="center"
		>
			<div
				class="background"
				style:background-position-x={`${backgroundX}px`}
				style:background-position-y={`${backgroundY}px`}
				style:rotate={`${robotRotation}rad`}
			></div>

			<div class="robot-wrapper">
				{#if leftLineSensor === 0 || rightLineSensor === 0}
					<svg class="predicted-line" viewBox="0 0 800 800">
						<defs>
							<mask id="line-mask" maskUnits="userSpaceOnUse">
								<rect width="800" height="800" fill="url(#mask-fade)"/>
							</mask>
							<linearGradient id="mask-fade" x1="0" y1="800" x2="0" y2="0" gradientUnits="userSpaceOnUse">
								<stop offset="0%" stop-color="white"/>
								<stop offset="100%" stop-color="black"/>
							</linearGradient>
						</defs>
						<path
							d={`M 400 800 Q 400 400, ${400 + currentCurveOffset} 0`}
							stroke="black"
							stroke-width="90"
							fill="none"
							mask="url(#line-mask)"
						/>
					</svg>
				{/if}

				<div
					class="sonar-ray"
					style:height="{sonarHeight}px"
					style:opacity={proximityFactor > 0 ? 1 : 0}
				>
					<div class="distance-label">{distance.toFixed(1)} cm</div>
				</div>
				<img class="w-[300px] block z-[2]" src={starling} alt="Robot" />
			</div>
		</div>

		<div class="flex flex-1 flex-col min-w-0 z-10 overflow-y-auto overflow-x-hidden h-full">
			{#if connected && !debuggers}
				<div class="sensor-message" role="status" aria-busy="true">
					<span class="relative flex size-12 items-center justify-center rounded-xl bg-surface-strong text-dominant" aria-hidden="true">
						<Icon icon={faTowerBroadcast} class="size-6" />
						<span class="listening"></span>
					</span>
					<div class="flex flex-col gap-2">
						<h3 class="text-[20px]">{$_("DEBUGGER_WAITING")}</h3>
						<p class="text-muted-foreground">{$_("DEBUGGER_WAITING_DESC")}</p>
					</div>
					<Button variant="outline" onclick={uploadCode}><Icon icon={faUpload} />{$_("DEBUGGER_UPLOAD_AGAIN")}</Button>
				</div>
			{:else if debuggers?.length === 0}
				<div class="sensor-message" role="status">
					<span class="flex size-12 items-center justify-center rounded-xl bg-surface-strong text-dominant" aria-hidden="true">
						<Icon icon={faPuzzlePiece} class="size-6" />
					</span>
					<div class="flex flex-col gap-2">
						<h3 class="text-[20px]">{$_("DEBUGGER_NOTHING")}</h3>
						<p class="text-muted-foreground">{$_("DEBUGGER_NOTHING_DESC")}</p>
					</div>
				</div>
			{:else}
				<SensorState />
			{/if}
		</div>
	</div>
</Windowed>

<style>
	.viewport {
		display: flex;
		justify-content: center;
		align-items: center;
		gap: 32px;
		padding: 32px;
		width: min(1000px, 90vw);
		height: min(600px, 70vh);
		overflow: hidden;
		position: relative;
	}

	.playground {
		position: relative;
		display: flex;
		flex-direction: column;
		align-items: center;
		transition: 0.4s ease-out;
	}

	.background {
		position: absolute;
		inset: -2000px;
		z-index: -1;
		background-image:
			linear-gradient(to right, var(--line) 1px, transparent 1px),
			linear-gradient(to bottom, var(--line) 1px, transparent 1px);
		background-size: 40px 40px;
	}

	.robot-wrapper {
		position: relative;
		display: flex;
		flex-direction: column;
		align-items: center;
	}

	.predicted-line {
		position: absolute;
		bottom: 100%;
		width: 800px;
		height: 800px;
		left: 50%;
		transform: translateX(-50%) translateY(300px);
		translate: 0 10px;
		z-index: 0;
		pointer-events: none;
	}

	.sonar-ray {
		position: absolute;
		bottom: 100%;
		width: 100px;
		background: linear-gradient(to top, color-mix(in srgb, var(--info) 90%, transparent), transparent);
		translate: 0 10px;
		z-index: 1;
		transition: opacity 0.4s ease-out, height 0.1s linear;
		display: flex;
		justify-content: center;
	}

	.sonar-ray::before {
		content: '';
		position: absolute;
		top: 0;
		width: 100px;
		height: 3px;
		background: var(--info);
		border-radius: 2px;
	}

	.distance-label {
		position: absolute;
		top: -30px;
		font-family: 'JetBrains Mono', monospace;
		font-weight: bold;
		font-size: 13px;
		color: var(--info);
		background: var(--raised);
		padding: 4px 8px;
		border-radius: 8px;
		border: 1px solid var(--info);
		white-space: nowrap;
	}

	/* Waiting and empty states, in the column where the values will show up */
	.sensor-message {
		display: flex;
		flex-direction: column;
		align-items: flex-start;
		gap: 24px;
		max-width: 48ch;
		margin: auto;
		padding: 24px;
		border: 1px solid var(--line);
		border-radius: 20px;
		background: var(--raised);
	}

	/* One calm ring while we listen for the robot */
	.listening {
		position: absolute;
		inset: 0;
		border-radius: 12px;
		border: 2px solid var(--dominant);
		animation: listening 1.6s ease-out infinite;
	}

	@keyframes listening {
		from {
			opacity: 0.6;
			transform: scale(1);
		}
		to {
			opacity: 0;
			transform: scale(1.4);
		}
	}

	@media (prefers-reduced-motion: reduce) {
		.listening {
			animation: none;
			opacity: 0;
		}
	}

	.debugging-off {
		position: absolute;
		inset: 0;
		z-index: 20;
		background: var(--raised);
		display: flex;
		flex-direction: column;
		justify-content: center;
		align-items: center;
		gap: 24px;
		padding: 32px;
		text-align: center;
	}
</style>
