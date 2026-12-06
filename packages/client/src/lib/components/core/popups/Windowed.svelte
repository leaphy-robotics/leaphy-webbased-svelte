<script lang="ts">
import { faGripVertical, faXmark } from "@fortawesome/free-solid-svg-icons";
import { getContext, type Snippet } from "svelte";
import { _ } from "svelte-i18n";
import IconButton from "$components/app/IconButton.svelte";
import { Icon } from "$lib/components/ui/icon/index.js";
import type { PopupState } from "$state/popup.svelte";

interface Props {
	title: string;
	children: Snippet;
	actions?: Snippet;
	onclose?: () => void | Promise<void>;
}

const popupState = getContext<PopupState>("state");
const { children, actions, title, onclose }: Props = $props();

let root: HTMLElement;
let titleBar: HTMLElement;

function clamp(value: number, a: number, b: number) {
	return Math.min(Math.max(a, b), Math.max(Math.min(a, b), value));
}

/**
 * Keeps the title bar inside the viewport, so the window can always be grabbed and closed.
 * Takes the window's rectangle on screen and returns how far it has to move.
 * A window wider than the viewport can still slide between its left and right edge.
 */
function correction(rect: DOMRect) {
	const barHeight = titleBar.offsetHeight;
	const left = clamp(rect.left, 0, window.innerWidth - rect.width);
	const top = clamp(rect.top, 0, window.innerHeight - barHeight);
	return { x: left - rect.left, y: top - rect.top };
}

/** The popup's box: it is placed with left/top plus a translate anchor, so we measure it. */
function getWindowRect() {
	const popup = root.closest<HTMLElement>("[role='dialog']") ?? root;
	return popup.getBoundingClientRect();
}

let drag:
	| {
			pointer: { x: number; y: number };
			position: { x: number; y: number };
			rect: DOMRect;
	  }
	| undefined;

function onpointerdown(event: PointerEvent) {
	if (event.button !== 0) return;
	// Buttons in the title bar shouldn't start a drag
	if ((event.target as HTMLElement).closest("button")) return;

	drag = {
		pointer: { x: event.clientX, y: event.clientY },
		position: { ...popupState.position },
		rect: getWindowRect(),
	};
	// Capture keeps the drag going when the pointer runs over an iframe or leaves the window
	titleBar.setPointerCapture(event.pointerId);
}

function onpointermove(event: PointerEvent) {
	if (!drag) return;

	const dx = event.clientX - drag.pointer.x;
	const dy = event.clientY - drag.pointer.y;
	const moved = new DOMRect(
		drag.rect.x + dx,
		drag.rect.y + dy,
		drag.rect.width,
		drag.rect.height,
	);
	const fix = correction(moved);

	popupState.position = {
		x: drag.position.x + dx + fix.x,
		y: drag.position.y + dy + fix.y,
	};
}

function onpointerup() {
	drag = undefined;
}

/** After the browser window shrinks, pull a window that fell outside back in. */
function onresize() {
	if (drag || !root) return;

	const fix = correction(getWindowRect());
	if (!fix.x && !fix.y) return;
	popupState.position = {
		x: popupState.position.x + fix.x,
		y: popupState.position.y + fix.y,
	};
}

async function close() {
	try {
		await onclose?.();
	} finally {
		popupState.close();
	}
}
</script>

<svelte:window {onresize} />

<div class="flex max-h-[calc(100vh-32px)] flex-col" bind:this={root}>
	<!-- svelte-ignore a11y_no_static_element_interactions -->
	<div
		bind:this={titleBar}
		class="flex h-13 shrink-0 cursor-move touch-none items-center gap-3 border-b border-line pr-2 pl-4 select-none"
		{onpointerdown}
		{onpointermove}
		{onpointerup}
		onpointercancel={onpointerup}
		onlostpointercapture={onpointerup}
	>
		<Icon icon={faGripVertical} class="size-3.5 text-muted-foreground" />
		<h2 class="flex-1 truncate text-[16px]">{title}</h2>
		<div class="flex items-center gap-1">
			{#if actions}{@render actions()}{/if}
			<IconButton icon={faXmark} label={$_("CLOSE")} onclick={close} />
		</div>
	</div>
	<div class="min-h-0 flex-1 overflow-auto">
		{@render children()}
	</div>
</div>
