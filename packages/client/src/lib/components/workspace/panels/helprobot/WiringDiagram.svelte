<script lang="ts">
/** A wiring diagram for the student's board, drawn from circuit text. Click to see it large. */
import {
	faMagnifyingGlassPlus,
	faPlug,
	faXmark,
} from "@fortawesome/free-solid-svg-icons";
import { layoutComponents } from "@leaphy-robotics/schemas";
import { _ } from "svelte-i18n";
import IconButton from "$components/app/IconButton.svelte";
import { parseCircuit } from "$domain/helprobot/circuit";
import { Button } from "$lib/components/ui/button/index.js";
import { Icon } from "$lib/components/ui/icon/index.js";

interface Props {
	circuit: string;
}
const { circuit }: Props = $props();

let canvas = $state<HTMLCanvasElement>();
let large = $state<HTMLCanvasElement>();
let dialog = $state<HTMLDialogElement>();
let status = $state<"loading" | "ready" | "failed">("loading");

function draw(target: HTMLCanvasElement) {
	return layoutComponents(target, parseCircuit(circuit));
}

$effect(() => {
	if (!canvas) return;
	status = "loading";
	try {
		draw(canvas).then(
			() => (status = "ready"),
			() => (status = "failed"),
		);
	} catch {
		status = "failed";
	}
});

function enlarge() {
	dialog?.showModal();
	if (large) draw(large).catch(() => {});
}
</script>

<figure class="m-0 overflow-hidden rounded-xl border border-line bg-white">
	<figcaption class="flex items-center gap-2 border-b border-line bg-surface py-1 pr-1 pl-3 text-sm font-semibold text-foreground">
		<Icon icon={faPlug} class="size-3.5 text-dominant" />
		<span class="min-w-0 flex-1">{$_("HELPROBOT_WIRING_TITLE")}</span>
		{#if status === "ready"}
			<IconButton icon={faMagnifyingGlassPlus} label={$_("HELPROBOT_WIRING_ENLARGE")} side="left" size="icon-xs" onclick={enlarge} />
		{/if}
	</figcaption>
	{#if status === "failed"}
		<p class="m-0 p-3 text-sm text-muted-foreground" role="status">{$_("HELPROBOT_WIRING_FAILED")}</p>
	{/if}
	<button type="button" class="block w-full cursor-zoom-in p-2 outline-none focus-visible:ring-4 focus-visible:ring-ring/30" class:hidden={status === "failed"} aria-busy={status === "loading"} aria-label={$_("HELPROBOT_WIRING_ENLARGE")} onclick={enlarge}>
		<canvas bind:this={canvas} class="block h-auto w-full"></canvas>
	</button>
</figure>

<!-- The diagram as large as the screen allows; Escape or the cross closes it -->
<dialog bind:this={dialog} class="m-auto max-h-[calc(100dvh-32px)] w-[min(1100px,calc(100dvw-32px))] rounded-3xl border-2 border-line bg-white p-0 backdrop:bg-(--overlay)" aria-label={$_("HELPROBOT_WIRING_TITLE")}>
	<div class="flex items-center gap-2 border-b border-line bg-surface py-2 pr-2 pl-5 font-semibold text-foreground">
		<Icon icon={faPlug} class="size-4 text-dominant" />
		<span class="flex-1">{$_("HELPROBOT_WIRING_TITLE")}</span>
		<!-- A plain button: a tooltip on the element that gets focus would swallow the first Escape -->
		<Button variant="ghost" size="icon-sm" aria-label={$_("CLOSE")} onclick={() => dialog?.close()}><Icon icon={faXmark} /></Button>
	</div>
	<div class="overflow-auto p-6">
		<canvas bind:this={large} class="mx-auto block h-auto max-h-[70dvh] w-auto max-w-full"></canvas>
	</div>
</dialog>
