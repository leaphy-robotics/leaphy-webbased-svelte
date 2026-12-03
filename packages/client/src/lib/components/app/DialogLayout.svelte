<script lang="ts">
/**
 * The standard inside of a popup: optional status icon, title, description,
 * body and a right-aligned footer. Keeps spacing identical across dialogs.
 */
import type { IconDefinition } from "@fortawesome/free-solid-svg-icons";
import type { Snippet } from "svelte";
import { Icon } from "$lib/components/ui/icon/index.js";
import { cn } from "$lib/utils.js";

interface Props {
	title: string;
	description?: string;
	icon?: IconDefinition;
	tone?: "default" | "warning" | "danger" | "success";
	/** Tailwind width class, e.g. w-[480px] */
	width?: string;
	children?: Snippet;
	footer?: Snippet;
	class?: string;
}
const {
	title,
	description,
	icon,
	tone = "default",
	width = "w-[480px]",
	children,
	footer,
	class: className,
}: Props = $props();

const tones = {
	default: "bg-surface-strong text-dominant",
	warning: "bg-warning-surface text-warning",
	danger: "bg-[color-mix(in_srgb,var(--danger)_12%,var(--bg))] text-danger",
	success: "bg-[color-mix(in_srgb,var(--success)_12%,var(--bg))] text-success",
};
</script>

<div class={cn("flex max-w-full flex-col gap-5 p-6", width, className)}>
	{#if icon}
		<div class={cn("flex size-11 items-center justify-center rounded-xl", tones[tone])}>
			<Icon {icon} class="size-5" />
		</div>
	{/if}
	<div class="flex flex-col gap-2">
		<h2 class="text-[20px]">{title}</h2>
		{#if description}<p class="max-w-[60ch] text-muted-foreground">{description}</p>{/if}
	</div>
	{#if children}{@render children()}{/if}
	{#if footer}
		<div class="flex flex-wrap items-center justify-end gap-3">{@render footer()}</div>
	{/if}
</div>
