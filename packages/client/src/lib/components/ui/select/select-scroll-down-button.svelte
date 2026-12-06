<script lang="ts">
import { faChevronDown } from "@fortawesome/free-solid-svg-icons";
import { Select as SelectPrimitive } from "bits-ui";
import { Icon } from "$lib/components/ui/icon/index.js";

import { cn, type WithoutChildrenOrChild } from "$lib/utils.js";

let {
	ref = $bindable(null),
	class: className,
	...restProps
}: WithoutChildrenOrChild<SelectPrimitive.ScrollDownButtonProps> = $props();
</script>

<SelectPrimitive.ScrollDownButton
	bind:ref
	data-slot="select-scroll-down-button"
	class={cn("bg-popover z-10 flex cursor-default items-center justify-center py-1 [&_svg:not([class*='size-'])]:size-4", className)}
	{...restProps}
>
	<Icon icon={faChevronDown}  />
</SelectPrimitive.ScrollDownButton>
