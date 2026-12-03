<script lang="ts">
import { DropdownMenu as DropdownMenuPrimitive } from "bits-ui";
import type { ComponentProps } from "svelte";
import { cn, type WithoutChildrenOrChild } from "$lib/utils.js";
import DropdownMenuPortal from "./dropdown-menu-portal.svelte";

let {
	ref = $bindable(null),
	sideOffset = 4,
	align = "start",
	portalProps,
	class: className,
	...restProps
}: DropdownMenuPrimitive.ContentProps & {
	portalProps?: WithoutChildrenOrChild<
		ComponentProps<typeof DropdownMenuPortal>
	>;
} = $props();
</script>

<DropdownMenuPortal {...portalProps}>
	<DropdownMenuPrimitive.Content
		bind:ref
		data-slot="dropdown-menu-content"
		{sideOffset}
		{align}
		class={cn(
			"data-open:animate-in data-closed:animate-out data-closed:fade-out-0 data-open:fade-in-0 data-closed:zoom-out-95 data-open:zoom-in-95 data-[side=bottom]:slide-in-from-top-2 data-[side=left]:slide-in-from-right-2 data-[side=right]:slide-in-from-left-2 data-[side=top]:slide-in-from-bottom-2 ring-foreground/10 bg-popover text-popover-foreground min-w-52 rounded-[13px] border border-line p-1 shadow-modal duration-100 z-[100010] max-h-(--bits-dropdown-menu-content-available-height) w-max max-w-[min(22rem,var(--bits-dropdown-menu-content-available-width))] origin-(--bits-dropdown-menu-content-transform-origin) overflow-x-hidden overflow-y-auto data-closed:overflow-hidden",
			className
		)}
		{...restProps}
	/>
</DropdownMenuPortal>
