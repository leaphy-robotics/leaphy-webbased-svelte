<script lang="ts">
import { DropdownMenu as DropdownMenuPrimitive } from "bits-ui";
import type { ComponentProps } from "svelte";
import { cn } from "$lib/utils.js";

let {
	ref = $bindable(null),
	class: className,
	inset,
	...restProps
}: ComponentProps<typeof DropdownMenuPrimitive.GroupHeading> & {
	inset?: boolean;
} = $props();
</script>

<DropdownMenuPrimitive.GroupHeading
	bind:ref
	data-slot="dropdown-menu-group-heading"
	data-inset={inset}
	class={cn("text-muted-foreground px-2.5 pt-2 pb-1 text-[12px] font-semibold data-inset:pl-8", className)}
	{...restProps}
/>
