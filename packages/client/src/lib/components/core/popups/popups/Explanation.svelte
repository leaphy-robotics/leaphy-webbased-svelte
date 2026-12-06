<script lang="ts">
import { computePosition, flip, shift, size } from "@floating-ui/dom";
import { arduino } from "@leaphy-robotics/leaphy-blocks";
import { layoutComponents } from "@leaphy-robotics/schemas";
import { type Block, Events } from "blockly";
import { getContext, onMount } from "svelte";
import { _ } from "svelte-i18n";
import SvelteMarkdown from "svelte-markdown";
import SensorExplainer from "$components/app/explainers/SensorExplainer.svelte";
import { findExplainer } from "$domain/blockly/explainers";
import AIState from "$state/ai.svelte";
import BlocklyState from "$state/blockly.svelte";
import type { PopupState } from "$state/popup.svelte";
import { track } from "$state/utils";

let position = $state<{ x: number; y: number }>();
let element: HTMLDivElement;
function click(event: MouseEvent) {
	if (element.contains(event.target as HTMLElement)) return;
	AIState.visible = false;
}

function keydown(event: KeyboardEvent) {
	if (event.key === "Escape") AIState.visible = false;
}

// svelte-ignore state_referenced_locally
const explainer = findExplainer(AIState.block);
const sensorOnly = $derived(AIState.mode === "sensor" && !!explainer);

let circuitCanvas = $state<HTMLCanvasElement>();
let showCircuit = $state(false);

async function calculatePosition() {
	const blockPath = AIState.block.getSvgRoot().querySelector(".blocklyPath");
	if (!blockPath) {
		AIState.visible = false;
		return;
	}

	position = await computePosition(blockPath, element, {
		placement: "right-start",
		strategy: "fixed",
		middleware: [
			// Beside the block, on whichever side has room (below it when neither
			// does), and clear of the header.
			flip({
				padding: 16,
				fallbackPlacements: ["left-start", "bottom-start", "top-start"],
			}),
			shift({ padding: { top: 76, right: 16, bottom: 16, left: 16 } }),
			size({
				padding: { top: 76, right: 16, bottom: 16, left: 16 },
				apply({ availableWidth, availableHeight, elements }) {
					Object.assign(elements.floating.style, {
						maxWidth: `${Math.max(0, availableWidth)}px`,
						maxHeight: `${Math.max(0, availableHeight)}px`,
					});
				},
			}),
		],
	});
}

$effect(() => {
	track(AIState.loading);
	track(AIState.content);
	track(AIState.mode);

	calculatePosition();
});

onMount(async () => {
	arduino.createSchemaBuilder();
	arduino.forBlock[AIState.block.type](AIState.block, arduino);
	if (arduino.builder && arduino.builder.components.length > 1) {
		await layoutComponents(circuitCanvas, arduino.builder);
		showCircuit = true;
	}

	BlocklyState.workspace.fireChangeListener(new Events.UiBase());

	await calculatePosition();
});
</script>

<svelte:body onclick={click} />
<svelte:window onkeydown={keydown} />
<div
	bind:this={element}
	class="fixed overflow-y-auto border border-line shadow-modal w-[400px] p-6 rounded-3xl bg-raised text-foreground"
	style:top={`${position?.y}px`}
	style:left={`${position?.x}px`}
>
	<h2 class="mt-0 mb-4 text-lead">{$_(sensorOnly ? explainer.title : "EXPLANATION")}</h2>

	{#if explainer}
		<div class={sensorOnly ? "" : "mb-4"}>
			<SensorExplainer {explainer} compact={!sensorOnly} />
		</div>
	{/if}

	<canvas bind:this={circuitCanvas} class="w-full {showCircuit && !sensorOnly ? 'block' : 'hidden'}"></canvas>

	{#if sensorOnly}
		<!-- The animation and its steps are the whole explanation -->
	{:else if AIState.loading}
		<div class="flex flex-col gap-1.5 my-4">
			{#each [0,1,2,3] as _}
				<div class="h-3.5 w-full rounded" style="background: linear-gradient(100deg, rgba(255,255,255,0) 40%, rgba(255,255,255,.5) 50%, rgba(255,255,255,0) 60%) #a5a5a550; background-size: 200% 100%; animation: 1s loading ease-in-out infinite;"></div>
			{/each}
		</div>
	{:else if AIState.content}
		<SvelteMarkdown source={AIState.content} />
	{:else}
		<div class="flex flex-col gap-1.5 my-4">{$_("AI_RATE_LIMITED")}</div>
	{/if}
</div>

<style>
@keyframes loading {
	to { background-position-x: -20%; }
}
</style>
