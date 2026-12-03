<script lang="ts">
import { faTriangleExclamation } from "@fortawesome/free-solid-svg-icons";
import { getContext } from "svelte";
import { _ } from "svelte-i18n";
import DialogLayout from "$components/app/DialogLayout.svelte";
import { Button } from "$lib/components/ui/button/index.js";
import type { PopupState } from "$state/popup.svelte";

interface Props {
	title: string;
	message: string;
	showCancel: boolean;
	/** Translation key of the confirm button */
	confirm?: string;
}

const { title, message, showCancel = true, confirm = "OK" }: Props = $props();

const popupState = getContext<PopupState>("state");

function cancel() {
	popupState.close(false);
}

function ok() {
	popupState.close(true);
}
</script>

<DialogLayout title={$_(title)} description={$_(message)} icon={faTriangleExclamation} tone="warning">
	{#snippet footer()}
		{#if showCancel}
			<Button variant="ghost" onclick={cancel}>{$_("CANCEL")}</Button>
		{/if}
		<Button onclick={ok}>{$_(confirm)}</Button>
	{/snippet}
</DialogLayout>
