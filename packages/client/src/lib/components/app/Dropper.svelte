<script lang="ts">
import { faMagicWandSparkles } from "@fortawesome/free-solid-svg-icons";
import type * as Blockly from "blockly";
import { onDestroy, onMount } from "svelte";
import { _ } from "svelte-i18n";
import { Icon } from "$lib/components/ui/icon/index.js";
import AIState from "$state/ai.svelte";
import BlocklyState from "$state/blockly.svelte";

function getBlockForPosition(event: PointerEvent) {
	return BlocklyState.workspace
		.getAllBlocks(true)
		.reverse()
		.find((block) => {
			const bounding = block.pathObject.svgPath.getBoundingClientRect();

			if (bounding.x > event.clientX || bounding.y > event.clientY)
				return false;
			return !(
				bounding.x + bounding.width < event.clientX ||
				bounding.y + bounding.height < event.clientY
			);
		});
}

let previous: Blockly.BlockSvg = null;
let selecting = false;
function pointerMove(event: PointerEvent) {
	if (!selecting) return;

	const block = getBlockForPosition(event);
	previous?.setHighlighted(false);
	block?.setHighlighted(true);

	previous = block;
}

async function select(event: PointerEvent) {
	if (!selecting) return;

	previous?.setHighlighted(false);
	selecting = false;

	const block = getBlockForPosition(event);
	if (!block) return;

	await AIState.explain(block);
}

function onclick() {
	selecting = true;
}

onMount(() => {
	document.body.addEventListener("pointermove", pointerMove);
	document.body.addEventListener("pointerup", select);
});
onDestroy(() => {
	document.body.removeEventListener("pointermove", pointerMove);
	document.body.removeEventListener("pointerup", select);
});
</script>

<button
	type="button"
	aria-label={$_("EXPLAIN_PICK")}
	title={$_("EXPLAIN_PICK")}
	aria-pressed={selecting}
	class="absolute right-[116px] bottom-9 cursor-pointer rounded-xl border-none bg-transparent p-0 transition-colors duration-150 outline-none hover:text-muted-foreground focus-visible:ring-4 focus-visible:ring-ring/30
		{selecting ? 'text-dominant' : 'text-[color-mix(in_srgb,var(--ink)_35%,var(--bg))]'}"
	{onclick}
>
	<Icon icon={faMagicWandSparkles} class="size-12" />
</button>
{#if selecting}
	<div class="fixed left-0 top-0 w-screen h-screen z-[9999999999] cursor-crosshair"></div>
{/if}
