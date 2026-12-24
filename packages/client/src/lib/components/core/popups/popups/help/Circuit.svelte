<script lang="ts">
import { faMagnifyingGlassPlus } from "@fortawesome/free-solid-svg-icons";
import { arduino } from "@leaphy-robotics/leaphy-blocks";
import { layoutComponents } from "@leaphy-robotics/schemas";
import { getContext } from "svelte";
import { _ } from "svelte-i18n";
import Shields from "$domain/blockly/shields.svelte";
import { Icon } from "$lib/components/ui/icon/index.js";
import PopupsState, { type PopupState } from "$state/popup.svelte";
import { track } from "$state/utils";
import WorkspaceState from "$state/workspace.svelte";
import Circuit from "../Circuit.svelte";

let popupState = getContext<PopupState>("state");

const canvas = document.createElement("canvas");
let image = $state<string>();
$effect(() => {
	track(WorkspaceState.code);
	track(Shields.current);
	layoutComponents(canvas, arduino.builder).then(() => {
		image = canvas.toDataURL();
	});
});

function zoomIn() {
	PopupsState.open({ component: Circuit, data: {}, allowInteraction: true });
	popupState.close();
}
</script>

<div class="flex flex-1 flex-col gap-3">
	<button
		type="button"
		class="group relative min-h-0 flex-1 cursor-pointer overflow-hidden rounded-xl outline-none focus-visible:ring-4 focus-visible:ring-ring/30"
		onclick={zoomIn}
	>
		<img class="h-full w-full object-contain" src={image} alt={$_("CIRCUIT")} />
		<span class="absolute inset-0 z-10 flex flex-col items-center justify-center gap-3 bg-[var(--overlay)] text-center font-semibold text-white opacity-0 transition-opacity duration-200 group-hover:opacity-100 group-focus-visible:opacity-100">
			<Icon icon={faMagnifyingGlassPlus} class="size-6" />
			{$_("CIRCUIT_ZOOM_HINT")}
		</span>
	</button>
	<p class="text-[13px] text-muted-foreground">{$_("CIRCUIT_DESCRIPTION")}</p>
</div>
