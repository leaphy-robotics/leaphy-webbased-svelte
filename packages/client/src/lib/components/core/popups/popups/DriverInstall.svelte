<script lang="ts">
import { getContext } from "svelte";
import { _ } from "svelte-i18n";
import install_drivers from "$assets/install_drivers.mp4";
import DialogLayout from "$components/app/DialogLayout.svelte";
import { Button } from "$lib/components/ui/button/index.js";
import type { PopupState } from "$state/popup.svelte";

const popupState = getContext<PopupState>("state");
function close() {
	popupState.close();
}
</script>

<DialogLayout title={$_("DRIVER_INSTALL_TITLE")} description={$_("DRIVER_INSTALL_TEXT")} width="w-[720px]">
	<!-- svelte-ignore a11y_media_has_caption -->
	<video src={install_drivers} controls={true} class="w-full rounded-2xl border border-line"></video>
	{#snippet footer()}
		<Button onclick={close}>{$_("CLOSE")}</Button>
	{/snippet}
</DialogLayout>
