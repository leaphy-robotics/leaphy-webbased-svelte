<script lang="ts">
import { onMount } from "svelte";
import ColorPicker from "$components/core/popups/popups/ColorPicker.svelte";
import ExplainBlock from "$components/core/popups/popups/ExplainBlock.svelte";
import HowItWorksPopup from "$components/core/popups/popups/HowItWorks.svelte";
import ColorPickerState from "$state/colorPicker.svelte";
import EmbedState from "$state/embed.svelte";
import ExplainState from "$state/explain.svelte";
import HowItWorks from "$state/howItWorks.svelte";
import PopupState from "$state/popup.svelte";
import Popup from "./Popup.svelte";

onMount(async () => {
	EmbedState.setupEmbedApi();
	await PopupState.setup();
});
</script>

<div class="fixed top-1/2 left-1/2 z-[99999]">
	{#each PopupState.popups as state (state.id)}
		<Popup {state} />
	{/each}

	{#if HowItWorks.visible}
		{#key HowItWorks.block}
			<HowItWorksPopup />
		{/key}
	{/if}

	{#if ExplainState.block}
		{#key ExplainState.block.id}
			<ExplainBlock />
		{/key}
	{/if}

	{#if ColorPickerState.visible}
		<ColorPicker />
	{/if}
</div>
