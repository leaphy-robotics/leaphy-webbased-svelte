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
	showCancel?: boolean;
	/** Translation key of the confirm button */
	confirm?: string;
	/** Translation key of the cancel button */
	cancelLabel?: string;
	/**
	 * Translation key of an optional third button, between cancel and confirm.
	 * Choosing it closes the popup with the value "extra".
	 */
	extra?: string;
}

const {
	title,
	message,
	showCancel = true,
	confirm = "OK",
	cancelLabel = "CANCEL",
	extra,
}: Props = $props();

const popupState = getContext<PopupState>("state");

function cancel() {
	popupState.close(false);
}

function ok() {
	popupState.close(true);
}
</script>

<DialogLayout title={$_(title)} description={$_(message)} icon={faTriangleExclamation} tone="warning" width={extra ? "w-[560px]" : undefined}>
	{#snippet footer()}
		{#if showCancel}
			<Button variant="ghost" onclick={cancel}>{$_(cancelLabel)}</Button>
		{/if}
		{#if extra}
			<Button variant="outline" onclick={() => popupState.close("extra")}>{$_(extra)}</Button>
		{/if}
		<Button onclick={ok}>{$_(confirm)}</Button>
	{/snippet}
</DialogLayout>
