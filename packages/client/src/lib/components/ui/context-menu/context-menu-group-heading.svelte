<script lang="ts">
import { ContextMenu as ContextMenuPrimitive } from "bits-ui";
import { cn } from "$lib/utils.js";

let {
	ref = $bindable(null),
	class: className,
	inset,
	...restProps
}: ContextMenuPrimitive.GroupHeadingProps & {
	inset?: boolean;
} = $props();
</script>

<ContextMenuPrimitive.GroupHeading
	bind:ref
	data-slot="context-menu-group-heading"
	data-inset={inset}
	class={cn("text-muted-foreground px-2.5 pt-2 pb-1 text-[12px] font-semibold data-inset:pl-8", className)}
	{...restProps}
/>
