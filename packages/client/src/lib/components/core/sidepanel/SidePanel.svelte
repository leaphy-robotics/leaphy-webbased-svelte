<script lang="ts">
import { onDestroy, onMount } from "svelte";
import ComponentRenderer from "$components/app/ComponentRenderer.svelte";
import WorkspaceState from "$state/workspace.svelte";

let width = $state(360);
const MIN_WIDTH = 240;
const MAX_WIDTH = 900;

function clamp(value: number) {
	return Math.min(MAX_WIDTH, Math.max(MIN_WIDTH, value));
}

function onkeydown(event: KeyboardEvent) {
	if (event.key === "ArrowLeft") width = clamp(width + 24);
	else if (event.key === "ArrowRight") width = clamp(width - 24);
	else return;
	event.preventDefault();
}

let x: number;
let dragging: boolean;
let initial: number;
function mousedown(event: MouseEvent) {
	x = event.pageX;
	initial = width;
	dragging = true;
}

function mousemove(event: MouseEvent) {
	if (!dragging) return;
	width = clamp(initial - (event.pageX - x));
}

function mouseup() {
	dragging = false;
}

onMount(() => {
	document.body.addEventListener("mousemove", mousemove);
	document.body.addEventListener("mouseup", mouseup);
});
onDestroy(() => {
	document.body.removeEventListener("mousemove", mousemove);
	document.body.removeEventListener("mouseup", mouseup);
});
</script>

<div class="pointer-events-auto flex border-l border-line bg-raised" style:width={`${width}px`}>
	<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
	<div
		role="separator"
		aria-orientation="vertical"
		aria-valuenow={width}
		aria-valuemin={MIN_WIDTH}
		aria-valuemax={MAX_WIDTH}
		tabindex="0"
		class="group relative -ml-2 flex w-4 shrink-0 cursor-col-resize items-center justify-center outline-none"
		onmousedown={mousedown}
		{onkeydown}
	>
		<span class="h-12 w-1.5 rounded-full bg-line transition-colors duration-150 group-hover:bg-muted-foreground group-focus-visible:bg-primary"></span>
	</div>
	<div class="min-w-0 flex-1">
		<ComponentRenderer component={WorkspaceState.SidePanel} />
	</div>
</div>
