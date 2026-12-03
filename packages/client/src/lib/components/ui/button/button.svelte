<script lang="ts" module>
import type {
	HTMLAnchorAttributes,
	HTMLButtonAttributes,
} from "svelte/elements";
import { tv, type VariantProps } from "tailwind-variants";
import { cn, type WithElementRef } from "$lib/utils.js";

export const buttonVariants = tv({
	// Pill-shaped "keys": a solid bottom shadow that the button presses down onto.
	base: "group/button relative inline-flex shrink-0 select-none items-center justify-center gap-2 whitespace-nowrap rounded-full border border-transparent font-sans font-semibold text-[15px] leading-none outline-none transition-[transform,box-shadow,background-color,color,border-color] duration-150 ease-out focus-visible:ring-4 focus-visible:ring-ring/35 aria-invalid:border-destructive disabled:cursor-not-allowed disabled:opacity-50 aria-disabled:cursor-not-allowed aria-disabled:opacity-50 [&_svg:not([class*='size-'])]:size-4 [&_svg]:pointer-events-none [&_svg]:shrink-0 cursor-pointer",
	variants: {
		variant: {
			default:
				"bg-primary text-primary-foreground shadow-[0_2px_0_0_var(--dominant-press)] hover:bg-[color-mix(in_srgb,var(--primary),white_8%)] active:not-disabled:translate-y-[2px] active:not-disabled:shadow-none aria-expanded:translate-y-[2px] aria-expanded:shadow-none",
			outline:
				"border-line bg-raised text-foreground shadow-[0_2px_0_0_var(--line)] hover:bg-surface hover:border-[color-mix(in_srgb,var(--ink)_30%,var(--bg))] active:not-disabled:translate-y-[2px] active:not-disabled:shadow-none aria-expanded:bg-surface-strong",
			secondary:
				"bg-surface-strong text-foreground hover:bg-[color-mix(in_srgb,var(--ink)_12%,var(--bg))] aria-expanded:bg-[color-mix(in_srgb,var(--ink)_12%,var(--bg))]",
			ghost:
				"text-foreground hover:bg-surface-strong aria-expanded:bg-surface-strong data-[active=true]:bg-[color-mix(in_srgb,var(--dominant)_12%,var(--bg))] data-[active=true]:text-dominant",
			destructive:
				"bg-danger text-white shadow-[0_2px_0_0_color-mix(in_srgb,var(--danger),black_35%)] hover:bg-[color-mix(in_srgb,var(--danger),white_8%)] active:not-disabled:translate-y-[2px] active:not-disabled:shadow-none focus-visible:ring-danger/35",
			link: "h-auto! rounded-md px-0! text-primary underline decoration-brand-accent decoration-2 underline-offset-4 hover:decoration-primary",
		},
		size: {
			default: "h-10 px-5 has-data-[slot=icon]:pl-4",
			xs: "h-7 gap-1 px-2.5 text-[13px] [&_svg:not([class*='size-'])]:size-3",
			sm: "h-9 gap-1.5 px-4 text-[14px] has-data-[slot=icon]:pl-3",
			lg: "h-12 px-6 text-[16px]",
			icon: "size-10",
			"icon-xs": "size-7 [&_svg:not([class*='size-'])]:size-3",
			"icon-sm": "size-9",
			"icon-lg": "size-12 [&_svg:not([class*='size-'])]:size-5",
		},
	},
	defaultVariants: {
		variant: "default",
		size: "default",
	},
});

export type ButtonVariant = VariantProps<typeof buttonVariants>["variant"];
export type ButtonSize = VariantProps<typeof buttonVariants>["size"];

export type ButtonProps = WithElementRef<HTMLButtonAttributes> &
	WithElementRef<HTMLAnchorAttributes> & {
		variant?: ButtonVariant;
		size?: ButtonSize;
		/** Shows a spinner, keeps the width and blocks double clicks. */
		loading?: boolean;
	};
</script>

<script lang="ts">
	import { faSpinner } from "@fortawesome/free-solid-svg-icons";
	import { Icon } from "$lib/components/ui/icon/index.js";

	let {
		class: className,
		variant = "default",
		size = "default",
		ref = $bindable(null),
		href = undefined,
		type = "button",
		disabled,
		loading = false,
		children,
		...restProps
	}: ButtonProps = $props();
</script>

{#if href}
	<a
		bind:this={ref}
		data-slot="button"
		class={cn(buttonVariants({ variant, size }), className)}
		href={disabled ? undefined : href}
		aria-disabled={disabled}
		role={disabled ? "link" : undefined}
		tabindex={disabled ? -1 : undefined}
		{...restProps}
	>
		{@render children?.()}
	</a>
{:else}
	<button
		bind:this={ref}
		data-slot="button"
		class={cn(buttonVariants({ variant, size }), className)}
		{type}
		disabled={disabled || loading}
		aria-busy={loading || undefined}
		{...restProps}
	>
		{#if loading}
			<span class="absolute inset-0 flex items-center justify-center" aria-hidden="true">
				<Icon icon={faSpinner} class="animate-spin" />
			</span>
			<span class="contents invisible">{@render children?.()}</span>
		{:else}
			{@render children?.()}
		{/if}
	</button>
{/if}
