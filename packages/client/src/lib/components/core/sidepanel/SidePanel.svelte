<script lang="ts">
import { untrack } from "svelte";
import ComponentRenderer from "$components/app/ComponentRenderer.svelte";
import HelpRobotPanel from "$components/workspace/panels/HelpRobot.svelte";
import WorkspaceState from "$state/workspace.svelte";

let width = $state(360);
/** A chat with blocks and diagrams in it needs more room than a list or code. */
const HELP_ROBOT_WIDTH = 420;
$effect(() => {
	if (WorkspaceState.SidePanel === HelpRobotPanel)
		untrack(() => {
			if (width < HELP_ROBOT_WIDTH) width = HELP_ROBOT_WIDTH;
		});
});
const MIN_WIDTH = 240;
const MAX_WIDTH = 900;
/** The editor next to the panel always keeps at least this much room. */
const EDITOR_MIN_WIDTH = 480;

let viewportWidth = $state(window.innerWidth);

const maxWidth = $derived(
	Math.max(MIN_WIDTH, Math.min(MAX_WIDTH, viewportWidth - EDITOR_MIN_WIDTH)),
);
/** The width on screen: what was asked for, as far as the window allows it. */
const shownWidth = $derived(Math.min(width, maxWidth));

function clamp(value: number) {
	return Math.min(maxWidth, Math.max(MIN_WIDTH, value));
}

function onkeydown(event: KeyboardEvent) {
	if (event.key === "ArrowLeft") width = clamp(shownWidth + 24);
	else if (event.key === "ArrowRight") width = clamp(shownWidth - 24);
	else return;
	event.preventDefault();
}

let startX = 0;
let initial = 0;
let dragging = $state(false);

function onpointerdown(event: PointerEvent) {
	if (event.button !== 0) return;
	startX = event.clientX;
	initial = shownWidth;
	dragging = true;
	// Capture keeps the drag going over the code editor and the embedded iframe
	(event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
	event.preventDefault();
}

function onpointermove(event: PointerEvent) {
	if (!dragging) return;
	width = clamp(initial - (event.clientX - startX));
}

function onpointerup() {
	dragging = false;
}
</script>

<svelte:window onresize={() => (viewportWidth = window.innerWidth)} />

<div class="relative z-10 flex shrink-0 border-l border-line bg-raised" style:width={`${shownWidth}px`}>
	<!-- svelte-ignore a11y_no_noninteractive_tabindex, a11y_no_noninteractive_element_interactions -->
	<div
		role="separator"
		aria-orientation="vertical"
		aria-valuenow={shownWidth}
		aria-valuemin={MIN_WIDTH}
		aria-valuemax={maxWidth}
		tabindex="0"
		class="group relative -ml-2 flex w-4 shrink-0 cursor-col-resize touch-none items-center justify-center outline-none select-none"
		{onpointerdown}
		{onpointermove}
		{onpointerup}
		onpointercancel={onpointerup}
		onlostpointercapture={onpointerup}
		{onkeydown}
	>
		<span class="h-12 w-1.5 rounded-full transition-colors duration-150 group-hover:bg-muted-foreground group-focus-visible:bg-primary {dragging ? 'bg-primary' : 'bg-line'}"></span>
	</div>
	<!-- While dragging, the panel's content (an iframe, the editor) must not swallow the pointer -->
	<div class="min-w-0 flex-1" class:pointer-events-none={dragging}>
		<ComponentRenderer component={WorkspaceState.SidePanel} />
	</div>
</div>
