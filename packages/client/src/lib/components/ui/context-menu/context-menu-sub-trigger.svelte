<script lang="ts">
import { faChevronRight } from "@fortawesome/free-solid-svg-icons";
import { ContextMenu as ContextMenuPrimitive } from "bits-ui";
import { Icon } from "$lib/components/ui/icon/index.js";

import { cn, type WithoutChild } from "$lib/utils.js";

let {
	ref = $bindable(null),
	class: className,
	inset,
	children,
	...restProps
}: WithoutChild<ContextMenuPrimitive.SubTriggerProps> & {
	inset?: boolean;
} = $props();
</script>

<ContextMenuPrimitive.SubTrigger
	bind:ref
	data-slot="context-menu-sub-trigger"
	data-inset={inset}
	class={cn(
		"focus:bg-accent focus:text-accent-foreground data-open:bg-accent data-open:text-accent-foreground rounded-sm px-2 py-1.5 text-sm data-inset:pl-8 [&_svg:not([class*='size-'])]:size-4 flex cursor-default items-center outline-hidden select-none [&_svg]:pointer-events-none [&_svg]:shrink-0",
		className
	)}
	{...restProps}
>
	{@render children?.()}
	<Icon icon={faChevronRight} class="cn-rtl-flip ml-auto" />
</ContextMenuPrimitive.SubTrigger>
