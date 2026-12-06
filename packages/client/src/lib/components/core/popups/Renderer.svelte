<script lang="ts">
import { onMount } from "svelte";
import ColorPicker from "$components/core/popups/popups/ColorPicker.svelte";
import Explanation from "$components/core/popups/popups/Explanation.svelte";
import AIState from "$state/ai.svelte";
import ColorPickerState from "$state/colorPicker.svelte";
import EmbedState from "$state/embed.svelte";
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

	{#if AIState.visible}
		{#key AIState.block}
			<Explanation />
		{/key}
	{/if}

	{#if ColorPickerState.visible}
		<ColorPicker />
	{/if}
</div>
