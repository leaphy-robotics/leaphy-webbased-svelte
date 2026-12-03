<script lang="ts">
import { faChevronRight } from "@fortawesome/free-solid-svg-icons";
import { Menubar as MenubarPrimitive } from "bits-ui";
import { Icon } from "$lib/components/ui/icon/index.js";

import { cn, type WithoutChild } from "$lib/utils.js";

let {
	ref = $bindable(null),
	class: className,
	inset = undefined,
	children,
	...restProps
}: WithoutChild<MenubarPrimitive.SubTriggerProps> & {
	inset?: boolean;
} = $props();
</script>

<MenubarPrimitive.SubTrigger
	bind:ref
	data-slot="menubar-sub-trigger"
	data-inset={inset}
	class={cn(
		"focus:bg-accent focus:text-accent-foreground data-open:bg-accent data-open:text-accent-foreground min-h-9 gap-2.5 rounded-sm px-2.5 py-1.5 text-[14px] data-inset:pl-8 [&_svg:not([class*='size-'])]:size-4 flex cursor-default items-center outline-none select-none",
		className
	)}
	{...restProps}
>
	{@render children?.()}
	<Icon icon={faChevronRight} class="cn-rtl-flip ml-auto size-4" />
</MenubarPrimitive.SubTrigger>
