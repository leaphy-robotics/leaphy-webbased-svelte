<script lang="ts">
import { faChevronRight } from "@fortawesome/free-solid-svg-icons";
import { DropdownMenu as DropdownMenuPrimitive } from "bits-ui";
import { Icon } from "$lib/components/ui/icon/index.js";

import { cn } from "$lib/utils.js";

let {
	ref = $bindable(null),
	class: className,
	inset,
	children,
	...restProps
}: DropdownMenuPrimitive.SubTriggerProps & {
	inset?: boolean;
} = $props();
</script>

<DropdownMenuPrimitive.SubTrigger
	bind:ref
	data-slot="dropdown-menu-sub-trigger"
	data-inset={inset}
	class={cn(
		"whitespace-nowrap focus:bg-accent focus:text-accent-foreground data-open:bg-accent data-open:text-accent-foreground not-data-[variant=destructive]:focus:**:text-accent-foreground min-h-9 gap-2.5 rounded-sm px-2.5 py-1.5 text-[14px] data-inset:pl-8 [&_svg:not([class*='size-'])]:size-4 flex cursor-default items-center outline-hidden select-none [&_svg]:pointer-events-none [&_svg]:shrink-0",
		className
	)}
	{...restProps}
>
	{@render children?.()}
	<Icon icon={faChevronRight} class="cn-rtl-flip ml-auto" />
</DropdownMenuPrimitive.SubTrigger>
