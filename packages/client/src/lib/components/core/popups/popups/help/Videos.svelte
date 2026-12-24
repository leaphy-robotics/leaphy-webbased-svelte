<script lang="ts">
import { getContext } from "svelte";
import { _, locale } from "svelte-i18n";
import { getTutorials, type Tutorial } from "$education/tutorials";
import type { PopupState } from "$state/popup.svelte";
import PopupsState, { Anchor } from "$state/popup.svelte";
import WorkspaceState from "$state/workspace.svelte";
import Thumbnail from "../tutorials/Thumbnail.svelte";
import Tutorials from "../tutorials/Tutorials.svelte";

interface Props {
	/** The first one large with two more below it, for when there is height to fill */
	stacked?: boolean;
}
let { stacked = false }: Props = $props();

const tutorials = $derived(
	getTutorials($locale, WorkspaceState.robot).slice(0, stacked ? 3 : undefined),
);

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

<div class="flex gap-3 {stacked ? 'flex-col' : 'overflow-x-auto'}">
	{#each tutorials as tutorial, index}
		<div class="shrink-0 {stacked ? 'w-full' : 'w-[218px]'}">
			<Thumbnail compact={stacked && index > 0} name={tutorial.name} item={tutorial.item} onclick={() => openTutorial(tutorial)} />
		</div>
	{/each}
</div>
