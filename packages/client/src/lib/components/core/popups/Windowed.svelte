<script lang="ts">
import { faGripVertical, faXmark } from "@fortawesome/free-solid-svg-icons";
import { getContext, onDestroy, onMount, type Snippet } from "svelte";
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

let x: number;
let y: number;
let moving: boolean;
function ondown(e: MouseEvent) {
	// Buttons in the title bar shouldn't start a drag
	if ((e.target as HTMLElement).closest("button")) return;
	x = e.pageX - popupState.position.x;
	y = e.pageY - popupState.position.y;
	moving = true;
}

function onmove(e: MouseEvent) {
	if (!moving) return;
	popupState.position = {
		x: e.pageX - x,
		y: e.pageY - y,
	};
}

function onup() {
	moving = false;
}

async function close() {
	try {
		await onclose?.();
	} finally {
		popupState.close();
	}
}

onMount(() => {
	document.body.addEventListener("mousemove", onmove);
	document.body.addEventListener("mouseup", onup);
});
onDestroy(() => {
	document.body.removeEventListener("mousemove", onmove);
	document.body.removeEventListener("mouseup", onup);
});
</script>

<div class="flex max-h-[calc(100vh-32px)] flex-col">
	<!-- svelte-ignore a11y_no_static_element_interactions -->
	<div
		class="flex h-13 shrink-0 cursor-move items-center gap-3 border-b border-line pr-2 pl-4 select-none"
		onmousedown={ondown}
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
