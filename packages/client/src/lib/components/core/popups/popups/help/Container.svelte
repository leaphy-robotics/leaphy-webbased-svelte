<script lang="ts">
import type { IconDefinition } from "@fortawesome/free-solid-svg-icons";
import type { Snippet } from "svelte";
import { Icon } from "$lib/components/ui/icon/index.js";

interface Props {
	children: Snippet;
	title?: string;
	icon?: IconDefinition;
}
let { children, title, icon }: Props = $props();
</script>

<section class="flex flex-col gap-3 rounded-xl border border-line bg-raised p-4">
	{#if title}
		<h3 class="flex items-center gap-2 text-[18px]">
			{#if icon}<Icon {icon} class="size-4 text-dominant" />{/if}
			{title}
		</h3>
	{/if}
	{@render children()}
</section>
