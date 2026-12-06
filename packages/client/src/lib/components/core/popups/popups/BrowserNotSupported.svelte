<script lang="ts">
import { faTriangleExclamation } from "@fortawesome/free-solid-svg-icons";
import { getContext } from "svelte";
import { _ } from "svelte-i18n";
import { Button } from "$lib/components/ui/button/index.js";
import { Icon } from "$lib/components/ui/icon/index.js";
import type { PopupState } from "$state/popup.svelte";

const popupState = getContext<PopupState>("state");
function close() {
	popupState.close();
}
function close_dont_show_again() {
	localStorage.setItem("dontShowBrowserNotSupported", "true");
	popupState.close();
}
</script>

<div class="flex w-[560px] flex-col gap-6 p-8">
	<div class="flex size-14 items-center justify-center rounded-2xl bg-warning-surface text-warning">
		<Icon icon={faTriangleExclamation} class="size-6" />
	</div>
	<div class="flex flex-col gap-2">
		<h2>{$_("BROWSER_NOT_SUPPORTED_TITLE")}</h2>
		<p class="text-muted-foreground">{$_("BROWSER_NOT_SUPPORTED")} {$_("BROWSER_NOT_SUPPORTED_1")}</p>
		<p class="font-medium">{$_("BROWSER_NOT_SUPPORTED_SUGGESTION")}</p>
	</div>
	<div class="flex justify-end gap-3">
		<Button variant="ghost" onclick={close_dont_show_again}>{$_("ACKNOWLEDGE_BROWSER_NOT_SUPPORTED_DONT_SHOW_AGAIN")}</Button>
		<Button onclick={close}>{$_("ACKNOWLEDGE_BROWSER_NOT_SUPPORTED")}</Button>
	</div>
</div>
