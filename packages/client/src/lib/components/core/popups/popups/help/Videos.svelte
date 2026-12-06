<script lang="ts">
import { getContext } from "svelte";
import { _, locale } from "svelte-i18n";
import { getTutorials, type Tutorial } from "$education/tutorials";
import type { PopupState } from "$state/popup.svelte";
import PopupsState, { Anchor } from "$state/popup.svelte";
import WorkspaceState from "$state/workspace.svelte";
import Thumbnail from "../tutorials/Thumbnail.svelte";
import Tutorials from "../tutorials/Tutorials.svelte";

let popupState = getContext<PopupState>("state");

function openTutorial(tutorial: Tutorial) {
	PopupsState.open({
		component: Tutorials,
		data: { initialTutorial: tutorial },
		allowInteraction: true,
		allowOverflow: true,
		// Pinned 16px from the bottom-right corner, whatever the popup's height
		anchor: Anchor.BottomRight,
		position: {
			x: window.innerWidth / 2 - 16,
			y: window.innerHeight / 2 - 16,
		},
	});
	popupState.close();
}
</script>

<div class="flex flex-nowrap gap-3 overflow-x-auto w-[366px]">
	{#each getTutorials($locale, WorkspaceState.robot) as tutorial}
		<div class="w-[218px] shrink-0">
			<Thumbnail name={tutorial.name} item={tutorial.item} onclick={() => openTutorial(tutorial)} />
		</div>
	{/each}
</div>
