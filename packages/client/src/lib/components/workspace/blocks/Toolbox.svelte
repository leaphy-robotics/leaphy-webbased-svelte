<script lang="ts">
import { utils, type WorkspaceSvg } from "blockly";
import { OverlayScrollbarsComponent } from "overlayscrollbars-svelte";
import { _ } from "svelte-i18n";
import addExtensionIcon from "$assets/add-extension.svg";
import AddExtension from "$components/core/popups/popups/AddExtension.svelte";
import type LeaphyToolbox from "$domain/blockly/category-ui/toolbox.svelte";
import Extensions from "$domain/blockly/extensions.svelte.js";
import robotsGroups from "$domain/robots.groups";
import { RobotType } from "$domain/robots.types";
import PopupState from "$state/popup.svelte";
import WorkspaceState from "$state/workspace.svelte";

interface Item {
	toolboxitemid: string;
	categorystyle: string;
	name: string;
}

interface Props {
	toolboxDef: Item[];
	workspace: WorkspaceSvg;
	selected: string;
}
let { toolboxDef, workspace, selected }: Props = $props();

function getColor(theme: string) {
	return workspace.getTheme().categoryStyles[theme].colour;
}

function addExtension() {
	PopupState.open({
		component: AddExtension,
		data: {},
		allowInteraction: false,
		allowOverflow: true,
		fullscreen: true,
	});
}

/** Keyboard activation: a click that didn't come from a pointer (those are Blockly's). */
function activate(event: MouseEvent, id: string) {
	if (event.detail !== 0) return;
	(workspace.getToolbox() as LeaphyToolbox | null)?.activate(id);
}

/** Arrow keys walk through the categories; Tab moves on to the next part of the screen as usual. */
function onkeydown(event: KeyboardEvent) {
	if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;

	const current = event.currentTarget as HTMLElement;
	const buttons = Array.from(
		current.parentElement.querySelectorAll<HTMLElement>("button.category"),
	);
	const next =
		buttons[buttons.indexOf(current) + (event.key === "ArrowDown" ? 1 : -1)];

	// Blockly's own arrow handling would switch category without moving the focus
	event.preventDefault();
	event.stopPropagation();
	next?.focus();
}

const enabledCategories = $derived(
	toolboxDef.filter((e) => Extensions.isEnabled(e.toolboxitemid)),
);
</script>

<div class="flex flex-col justify-between bg-(--toolbox) gap-1.5 h-full w-20 overflow-x-visible">
	<OverlayScrollbarsComponent defer options={{ scrollbars: { theme: 'os-theme-light', autoHide: 'leave' } }}>
		<div class="flex flex-col overflow-x-hidden gap-1 flex-1 py-1">
			<!-- Blockly's focus manager needs an element of its own for the toolbox -->
			<div id="focusable"></div>
			{#each enabledCategories as item}
				<!--
					Blockly selects a category on pointerdown and finds it by the id of the element
					that was pressed. That is the span, which fills the whole button; everything
					inside it lets the pointer through. Enter and Space arrive as a click without a
					pointer, which is handled here.
				-->
				<button
					type="button"
					class="category block min-h-19 w-20 cursor-pointer border-none p-0 text-white transition-colors duration-150 hover:bg-white/10"
					aria-pressed={selected === item.toolboxitemid}
					style:background={selected === item.toolboxitemid ? getColor(item.categorystyle) : undefined}
					onclick={(event) => activate(event, item.toolboxitemid)}
					{onkeydown}
				>
					<span
						class="flex min-h-19 w-full items-center justify-center border-l-8 border-solid py-2 pr-1.5 pl-1"
						id={item.toolboxitemid}
						style:border-color={getColor(item.categorystyle)}
					>
						<span class="pointer-events-none flex w-full flex-col items-center justify-center gap-1.5">
							<span class="flex items-center justify-center">
								<img class="h-6 w-6 object-contain" src={`blockly-assets/${item.toolboxitemid}.svg`} alt="">
							</span>
							<span class="w-full shrink-0 text-center text-[11px] leading-tight font-bold break-words hyphens-auto">{utils.parsing.replaceMessageReferences(item.name)}</span>
						</span>
					</span>
				</button>
			{/each}
		</div>
	</OverlayScrollbarsComponent>

	{#if !([RobotType.L_MICROPYTHON, ...robotsGroups.L_FLITZ_ALL].includes(WorkspaceState.robot.type))}
		<button type="button" onclick={addExtension} aria-label={$_("ADD_EXTENSION")} title={$_("ADD_EXTENSION")} class="add-extension flex cursor-pointer justify-center border-none bg-primary p-4 transition-colors duration-150 hover:bg-dominant-press">
			<img class="object-contain w-7 h-7" src={addExtensionIcon} alt="">
		</button>
	{/if}
</div>

<style>
	/* The rail is dark and a selected category is brightly coloured, so the focus ring is
	   white with an ink ring inside it: visible on both. */
	.category:focus-visible,
	.add-extension:focus-visible {
		outline: 3px solid #fff;
		outline-offset: -3px;
		box-shadow: inset 0 0 0 5px var(--ink);
	}
</style>
