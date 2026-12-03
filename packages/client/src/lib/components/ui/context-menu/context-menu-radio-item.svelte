<script lang="ts">
import { faCheck } from "@fortawesome/free-solid-svg-icons";
import { ContextMenu as ContextMenuPrimitive } from "bits-ui";
import { Icon } from "$lib/components/ui/icon/index.js";

import { cn, type WithoutChild } from "$lib/utils.js";

let {
	ref = $bindable(null),
	class: className,
	inset,
	children: childrenProp,
	closeOnSelect = false,
	...restProps
}: WithoutChild<ContextMenuPrimitive.RadioItemProps> & {
	inset?: boolean;
} = $props();
</script>

<ContextMenuPrimitive.RadioItem
	bind:ref
	{closeOnSelect}
	data-slot="context-menu-radio-item"
	data-inset={inset}
	class={cn(
		"focus:bg-accent focus:text-accent-foreground min-h-9 gap-2.5 rounded-sm py-1.5 pr-8 pl-2.5 text-[14px] data-inset:pl-8 [&_svg:not([class*='size-'])]:size-4 relative flex cursor-default items-center outline-hidden select-none data-disabled:pointer-events-none data-disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:shrink-0",
		className
	)}
	{...restProps}
>
	{#snippet children({ checked })}
		<span class="absolute right-2 pointer-events-none">
			{#if checked}
				<Icon icon={faCheck}  />
			{/if}
		</span>
		{@render childrenProp?.({ checked })}
	{/snippet}
</ContextMenuPrimitive.RadioItem>
