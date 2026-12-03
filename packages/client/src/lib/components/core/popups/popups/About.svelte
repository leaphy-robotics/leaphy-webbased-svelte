<script lang="ts">
import { getContext } from "svelte";
import { _ } from "svelte-i18n";
import contribute from "$assets/contribute-foundation.png";
import DialogLayout from "$components/app/DialogLayout.svelte";
import { Button } from "$lib/components/ui/button/index.js";
import type { PopupState } from "$state/popup.svelte";

const popupState = getContext<PopupState>("state");
function close() {
	popupState.close();
}
</script>

<DialogLayout title={$_("MORE_ABOUT")} width="w-[600px]">
	<div class="flex flex-col gap-3 text-[15px] leading-relaxed">
		<p>
			{$_("INFO_INTRO")}
			<a class="font-semibold text-primary underline decoration-brand-accent decoration-2 underline-offset-4 hover:decoration-primary" href="https://github.com/leaphy-robotics" target="_blank" rel="noopener">{$_("INFO_GITHUB")}</a>
		</p>
		<p>{$_("INFO_OPEN_SOURCE")}</p>
		<p>{$_("INFO_THANKS")}</p>
		<p class="text-muted-foreground">{$_("INFO_TEAM")}</p>
	</div>
	<img class="h-12 w-auto self-start" src={contribute} alt="Contribute foundation" />
	{#snippet footer()}
		<Button onclick={close}>{$_("CLOSE")}</Button>
	{/snippet}
</DialogLayout>
