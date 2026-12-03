<script lang="ts">
/**
 * Compatibility wrapper over the shadcn Button for screens that still use the
 * old `mode` API. New code should import `$lib/components/ui/button` directly.
 */
import type { IconDefinition } from "@fortawesome/free-solid-svg-icons";
import {
	Button,
	type ButtonSize,
	type ButtonVariant,
} from "$lib/components/ui/button/index.js";
import { Icon } from "$lib/components/ui/icon/index.js";
import { cn } from "$lib/utils.js";

interface Props {
	name?: string;
	icon?: IconDefinition | string;
	onclick?: (event: MouseEvent) => void;
	disabled?: boolean;
	loading?: boolean;
	mode: "primary" | "secondary" | "outlined" | "accent" | "tint" | "ghost";
	bold?: boolean;
	type?: "button" | "submit";
	inline?: boolean;
	center?: boolean;
	large?: boolean;
	iconAlign?: "left" | "right";
	grow?: boolean;
	ariaLabel?: string;
	class?: string;
}

const {
	name,
	mode,
	onclick,
	icon,
	disabled,
	loading = false,
	inline = false,
	type = "button",
	large = false,
	iconAlign = "left",
	grow = false,
	ariaLabel,
	class: className,
}: Props = $props();

const variants: Record<Props["mode"], ButtonVariant> = {
	primary: "default",
	accent: "default",
	secondary: "outline",
	outlined: "outline",
	tint: "secondary",
	ghost: "ghost",
};

const size = $derived<ButtonSize>(
	!name
		? inline
			? "icon-xs"
			: "icon-sm"
		: inline
			? "xs"
			: large
				? "lg"
				: "default",
);
</script>

{#snippet iconSnippet()}
	{#if icon}
		{#if typeof icon === "string"}
			<img data-slot="icon" class="size-4" src={icon} alt="" aria-hidden="true" />
		{:else}
			<Icon {icon} />
		{/if}
	{/if}
{/snippet}

<Button
	variant={variants[mode]}
	{size}
	{type}
	{onclick}
	{disabled}
	{loading}
	aria-label={ariaLabel}
	title={!name ? ariaLabel : undefined}
	class={cn(grow && "flex-1", className)}
>
	{#if iconAlign === "left"}{@render iconSnippet()}{/if}
	{#if name}{name}{/if}
	{#if iconAlign === "right"}{@render iconSnippet()}{/if}
</Button>
