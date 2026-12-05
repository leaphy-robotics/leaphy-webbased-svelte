<script lang="ts" module>
import type {
	HTMLAnchorAttributes,
	HTMLButtonAttributes,
} from "svelte/elements";
import { tv, type VariantProps } from "tailwind-variants";
import { cn, type WithElementRef } from "$lib/utils.js";

export const buttonVariants = tv({
	// Pill-shaped "keys" that press down onto a solid bottom shadow. The look and
	// every state (hover, pressed, focus, disabled) live in app.css under `.key`.
	base: "key group/button relative inline-flex shrink-0 select-none items-center justify-center gap-2 whitespace-nowrap rounded-full font-sans font-semibold text-[15px] leading-none aria-invalid:border-destructive [&_svg:not([class*='size-'])]:size-4 [&_svg]:pointer-events-none [&_svg]:shrink-0 cursor-pointer",
	variants: {
		variant: {
			default: "key-primary",
			outline: "key-outline",
			secondary: "key-secondary",
			ghost: "key-ghost",
			destructive: "key-danger",
			link: "key-link h-auto! rounded-md px-0!",
		},
		size: {
			default: "h-10 px-5 has-data-[slot=icon]:pl-4",
			xs: "h-7 gap-1 px-2.5 text-[13px] [&_svg:not([class*='size-'])]:size-3",
			sm: "h-9 gap-1.5 px-4 text-[14px] has-data-[slot=icon]:pl-3",
			lg: "key-lg h-12 px-6 text-[16px]",
			icon: "size-10",
			"icon-xs": "size-7 [&_svg:not([class*='size-'])]:size-3",
			"icon-sm": "size-9",
			"icon-lg": "key-lg size-12 [&_svg:not([class*='size-'])]:size-5",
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
