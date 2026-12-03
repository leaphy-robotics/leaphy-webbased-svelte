<script lang="ts">
import { getContext } from "svelte";
import { _ } from "svelte-i18n";
import contribute from "$assets/contribute-foundation.png";
import leaphyLogo from "$assets/leaphy-logo-color.svg";
import { Button } from "$lib/components/ui/button/index.js";
import type { PopupState } from "$state/popup.svelte";

const popupState = getContext<PopupState>("state");
function close() {
	localStorage.setItem("credits", "true");
	popupState.close();
}
</script>

<div class="flex w-[560px] flex-col gap-8 p-8">
	<div class="flex flex-col gap-2">
		<h2>{$_("CREDITS_TITLE")}</h2>
		<p class="max-w-[52ch] text-muted-foreground">{$_("CREDITS_INTRODUCTION")}</p>
	</div>
	<div class="flex items-center gap-8 rounded-2xl bg-surface px-6 py-5">
		<img class="h-8 w-auto" src={leaphyLogo} alt="Leaphy foundation" />
		<span class="h-10 w-px bg-line" aria-hidden="true"></span>
		<img class="h-12 w-auto" src={contribute} alt="Contribute foundation" />
	</div>
	<Button size="lg" class="self-end" onclick={close}>{$_("START")}</Button>
</div>
