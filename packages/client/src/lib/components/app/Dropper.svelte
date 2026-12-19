<script lang="ts">
/**
 * The wand: press it, then click any block to have it explained. While it is
 * on, the whole screen is in "pick a block" mode: a frame around the editor,
 * an outline on the block under the pointer, and a way out.
 */
import {
	faMagicWandSparkles,
	faXmark,
} from "@fortawesome/free-solid-svg-icons";
import type { BlockSvg } from "blockly";
import { onDestroy } from "svelte";
import { _ } from "svelte-i18n";
import { Icon } from "$lib/components/ui/icon/index.js";
import BlocklyState from "$state/blockly.svelte";
import ExplainState from "$state/explain.svelte";

let active = $state(false);
let pointer = $state({ x: 0, y: 0 });
let target = $state.raw<BlockSvg>();
let outline = $state.raw<DOMRect>();

/** The smallest block under the pointer, so a click picks the block it is on. */
function blockAt(x: number, y: number): BlockSvg | undefined {
	let best: BlockSvg | undefined;
	let bestArea = Number.POSITIVE_INFINITY;

	for (const block of BlocklyState.workspace.getAllBlocks(false)) {
		if (block.isShadow() || block.isInsertionMarker()) continue;

		const box = block.pathObject.svgPath.getBoundingClientRect();
		const inside =
			x >= box.left && x <= box.right && y >= box.top && y <= box.bottom;
		if (inside && box.width * box.height < bestArea) {
			best = block;
			bestArea = box.width * box.height;
		}
	}

	return best;
}

function setTarget(block: BlockSvg | undefined) {
	target = block;
	outline = block?.pathObject.svgPath.getBoundingClientRect();
}

function start(event: MouseEvent) {
	pointer = { x: event.clientX, y: event.clientY };
	active = true;
}

function stop() {
	active = false;
	setTarget(undefined);
}

function onpointermove({ clientX: x, clientY: y }: PointerEvent) {
	pointer = { x, y };
	setTarget(blockAt(x, y));
}

function onclick(event: MouseEvent) {
	const block = blockAt(event.clientX, event.clientY);
	if (!block) return;

	stop();
	// Keeps this click from counting as a click outside the popup it opens.
	event.stopPropagation();
	ExplainState.open(block);
}

function onkeydown(event: KeyboardEvent) {
	if (active && event.key === "Escape") stop();
}

onDestroy(() => setTarget(undefined));
</script>

<svelte:window {onkeydown} />

<button
	type="button"
	aria-label={$_("EXPLAIN_PICK")}
	title={$_("EXPLAIN_PICK")}
	aria-pressed={active}
	data-testid="explain-wand"
	class="absolute right-[116px] bottom-9 cursor-pointer rounded-xl border-none bg-transparent p-0 transition-colors duration-150 outline-none hover:text-muted-foreground focus-visible:ring-4 focus-visible:ring-ring/30
		{active ? 'text-dominant' : 'text-[color-mix(in_srgb,var(--ink)_35%,var(--bg))]'}"
	onclick={start}
>
	<Icon icon={faMagicWandSparkles} class="size-12" />
</button>

{#if active}
	<div class="fixed inset-0 z-[100000] cursor-crosshair" role="presentation" data-testid="explain-pick" {onpointermove} {onclick}></div>

	<!-- A flat frame says the whole screen is in another mode, without dimming the blocks. -->
	<div class="pointer-events-none fixed inset-0 z-[100001] shadow-[inset_0_0_0_4px_var(--dominant)]"></div>

	<div
		class="fixed bottom-6 left-1/2 z-[100002] flex -translate-x-1/2 items-center gap-3 rounded-full bg-dominant py-1 pr-1 pl-5 font-semibold whitespace-nowrap text-white shadow-[0_3px_0_0_var(--dominant-press)]"
		role="status"
	>
		<Icon icon={faMagicWandSparkles} class="size-4" />
		{$_("EXPLAIN_PICK_HINT")}
		<button
			type="button"
			aria-label={$_("CANCEL")}
			class="grid size-10 cursor-pointer place-items-center rounded-full border-none bg-white/15 text-white transition-colors duration-150 hover:bg-white/25 focus-visible:ring-4 focus-visible:ring-white/40"
			onclick={stop}
		>
			<Icon icon={faXmark} class="size-4" />
		</button>
	</div>

	{#if outline}
		<div
			class="pointer-events-none fixed z-[100001] rounded-xl border-[3px] border-dominant transition-[left,top,width,height] duration-150 ease-out"
			style:left={`${outline.left - 6}px`}
			style:top={`${outline.top - 6}px`}
			style:width={`${outline.width + 12}px`}
			style:height={`${outline.height + 12}px`}
		></div>
	{/if}

	{#if target}
		<span
			class="pointer-events-none fixed z-[100003] rounded-full bg-foreground px-3 py-1 text-[13px] font-semibold whitespace-nowrap text-background"
			style:left={`${pointer.x + 16}px`}
			style:top={`${pointer.y + 20}px`}
		>
			{$_("EXPLAIN_PICK_TARGET")}
		</span>
	{/if}
{/if}
