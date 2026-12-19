<script lang="ts">
/**
 * Real blocks in the chat: the same renderer, theme and colours as the editor,
 * read-only. Gaps show up as grey "?" blocks for the student to replace.
 */
import * as Blockly from "blockly";
import { onMount } from "svelte";
import { _ } from "svelte-i18n";
import Extensions from "$domain/blockly/extensions.svelte";
import { dark, light } from "$domain/blockly/theme";
import { locateBlocks } from "$domain/helprobot/pseudocode/catalog";
import {
	loadBlocks,
	type SnippetState,
} from "$domain/helprobot/pseudocode/parse";
import { defineGapBlocks } from "$domain/helprobot/pseudocode/schema";
import AppState, { Theme } from "$state/app.svelte";
import BlocklyState from "$state/blockly.svelte";
import WorkspaceState from "$state/workspace.svelte";

interface Props {
	state: SnippetState;
	/** Say in which toolbox categories these blocks are, with a click to open each */
	locate?: boolean;
}
const { state: snippet, locate = false }: Props = $props();

/** Numbers, text and gaps are not something to go and find */
const SKIP = new Set([
	"math_number",
	"text",
	"logic_boolean",
	"helprobot_gap",
	"helprobot_gap_stack",
	"leaphy_start",
]);

function typesOf(block: Blockly.serialization.blocks.State, into: Set<string>) {
	if (!SKIP.has(block.type)) into.add(block.type);
	for (const input of Object.values(block.inputs ?? {})) {
		if (input.block) typesOf(input.block, into);
		if (input.shadow) typesOf(input.shadow, into);
	}
	if (block.next?.block) typesOf(block.next.block, into);
	return into;
}

// svelte-ignore state_referenced_locally
const locations = locate
	? locateBlocks(
			[
				...snippet.blocks.blocks.reduce(
					(types, block) => typesOf(block, types),
					new Set<string>(),
				),
			],
			WorkspaceState.robot,
			BlocklyState.workspace,
		)
	: [];

/** Blocks are drawn a little smaller than in the editor, and smaller still to fit a narrow panel */
const SCALE = 0.7;
const MIN_SCALE = 0.6;
const PADDING = 4;
/** Space between separate stacks in one snippet */
const GAP = 16;

let frame = $state<HTMLDivElement>();
let container = $state<HTMLDivElement>();

onMount(() => {
	if (!container) return;
	defineGapBlocks();

	const workspace = Blockly.inject(container, {
		renderer: "zelos",
		media: "blockly-assets",
		theme: AppState.theme === Theme.DARK ? dark : light,
		readOnly: true,
		zoom: { startScale: SCALE },
		move: { scrollbars: false, drag: false, wheel: false },
	});

	// Injecting makes this the workspace Blockly calls "main". The editor is,
	// and things like adding an extension look it up that way.
	const keepMain = () => {
		if (BlocklyState.workspace)
			Blockly.common.setMainWorkspace(BlocklyState.workspace);
	};
	keepMain();

	Blockly.Events.disable();
	try {
		loadBlocks($state.snapshot(snippet), workspace);
	} finally {
		Blockly.Events.enable();
	}

	// Rendering is deferred: wait for it before measuring
	Blockly.renderManagement.finishQueuedRenders().then(() => {
		if (!container) return;

		// Separate stacks go under each other
		let y = 0;
		for (const block of workspace.getTopBlocks(true)) {
			const size = block.getHeightWidth();
			block.moveTo(new Blockly.utils.Coordinate(0, y));
			y += size.height + GAP;
		}
		const bounds = workspace.getBlocksBoundingBox();

		// Shrink wide snippets to the panel, as far as they stay readable
		const room = (frame?.clientWidth ?? 0) - 16 - PADDING * 2;
		const scale =
			room > 0
				? Math.max(
						MIN_SCALE,
						Math.min(SCALE, room / (bounds.right - bounds.left)),
					)
				: SCALE;
		workspace.setScale(scale);

		container.style.width = `${(bounds.right - bounds.left) * scale + PADDING * 2}px`;
		container.style.height = `${(bounds.bottom - bounds.top) * scale + PADDING * 2}px`;
		Blockly.svgResize(workspace);
		workspace.translate(
			-bounds.left * scale + PADDING,
			-bounds.top * scale + PADDING,
		);
	});

	return () => {
		workspace.dispose();
		keepMain();
	};
});
</script>

<div class="flex min-w-0 flex-col gap-2">
	<!-- Wide snippets scroll sideways inside their own box, the chat itself never does -->
	<div bind:this={frame} class="w-full overflow-x-auto rounded-xl border border-line bg-surface p-2" role="img" aria-label={$_("HELPROBOT_BLOCKS_LABEL")}>
		<div class="snippet" bind:this={container}></div>
	</div>
	{#if locations.length}
		<div class="flex flex-wrap items-center gap-x-2 gap-y-1.5 text-sm text-muted-foreground">
			<span>{$_("HELPROBOT_FIND_IN")}</span>
			{#each locations as location}
				<button
					type="button"
					class="flex h-7 cursor-pointer items-center gap-1.5 rounded-full border border-line bg-raised px-2.5 font-semibold text-foreground outline-none transition-colors duration-150 hover:bg-surface-strong focus-visible:ring-4 focus-visible:ring-ring/30"
					onclick={() => Extensions.selectCategory(location.id)}
				>
					<span class="size-2.5 rounded-full" style:background={location.colour} aria-hidden="true"></span>{location.name}
				</button>
			{/each}
		</div>
	{/if}
</div>

<style>
	.snippet {
		width: 0;
		height: 0;
		overflow: hidden;
	}

	/* Only the blocks: no workspace grid or background */
	.snippet :global(.blocklyMainBackground) {
		fill: transparent;
		stroke: none;
	}

	.snippet :global(.blocklySvg) {
		background: transparent;
	}
</style>
