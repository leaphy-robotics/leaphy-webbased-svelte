<script lang="ts">
import { faCircleExclamation } from "@fortawesome/free-solid-svg-icons";
import { getContext } from "svelte";
import { _ } from "svelte-i18n";
import DialogLayout from "$components/app/DialogLayout.svelte";
import Feedback from "$components/core/popups/popups/Feedback.svelte";
import { Button } from "$lib/components/ui/button/index.js";
import PopupsState, { type PopupState } from "$state/popup.svelte";

interface Props {
	title: string;
	message: string;
}

const { title, message }: Props = $props();

const popupState = getContext<PopupState>("state");
function ok() {
	popupState.close();
}

function feedback() {
	popupState.close();
	PopupsState.open({
		component: Feedback,
		data: {},
		allowInteraction: false,
	});
}
</script>

<div role="alert" class="contents">
	<DialogLayout title={$_(title)} description={$_(message)} icon={faCircleExclamation} tone="danger">
		{#snippet footer()}
			<Button variant="ghost" onclick={feedback}>{$_("SEND_FEEDBACK")}</Button>
			<Button onclick={ok}>{$_("OK")}</Button>
		{/snippet}
	</DialogLayout>
</div>
