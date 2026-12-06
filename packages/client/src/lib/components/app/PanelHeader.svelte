<script lang="ts">
/** Title row for side panels: icon, title, optional actions and a close button. */
import {
	faXmark,
	type IconDefinition,
} from "@fortawesome/free-solid-svg-icons";
import type { Snippet } from "svelte";
import { _ } from "svelte-i18n";
import IconButton from "$components/app/IconButton.svelte";
import { Icon } from "$lib/components/ui/icon/index.js";

interface Props {
	title: string;
	icon?: IconDefinition;
	onclose?: () => void;
	actions?: Snippet;
}
const { title, icon, onclose, actions }: Props = $props();
</script>

<div class="flex h-13 shrink-0 items-center gap-3 border-b border-line pr-2 pl-4">
	{#if icon}<Icon {icon} class="size-4 text-dominant" />{/if}
	<h2 class="flex-1 truncate text-[16px]">{title}</h2>
	{#if actions}{@render actions()}{/if}
	{#if onclose}
		<IconButton icon={faXmark} label={$_("CLOSE")} side="left" onclick={onclose} />
	{/if}
</div>
