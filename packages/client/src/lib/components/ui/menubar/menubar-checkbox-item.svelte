<script lang="ts">
import { faCheck, faMinus } from "@fortawesome/free-solid-svg-icons";
import { Menubar as MenubarPrimitive } from "bits-ui";
import type { Snippet } from "svelte";
import { Icon } from "$lib/components/ui/icon/index.js";

import { cn, type WithoutChildrenOrChild } from "$lib/utils.js";

let {
	ref = $bindable(null),
	class: className,
	checked = $bindable(false),
	indeterminate = $bindable(false),
	inset,
	children: childrenProp,
	closeOnSelect = false,
	...restProps
}: WithoutChildrenOrChild<MenubarPrimitive.CheckboxItemProps> & {
	inset?: boolean;
	children?: Snippet;
} = $props();
</script>

<MenubarPrimitive.CheckboxItem
	bind:ref
	{closeOnSelect}
	bind:checked
	bind:indeterminate
	data-slot="menubar-checkbox-item"
	data-inset={inset}
	class={cn(
		"focus:bg-accent focus:text-accent-foreground focus:**:text-accent-foreground gap-2 rounded-md py-1.5 pr-2 pl-8 text-sm data-inset:pl-8 relative flex cursor-default items-center outline-hidden select-none data-disabled:pointer-events-none [&_svg]:pointer-events-none [&_svg]:shrink-0",
		className
	)}
	{...restProps}
>
	{#snippet children({ checked: checked, indeterminate: indeterminate })}
		<span
			class="left-2 size-4 [&_svg:not([class*='size-'])]:size-4 pointer-events-none absolute flex items-center justify-center"
		>
			{#if indeterminate}
				<Icon icon={faMinus}  />
			{:else if checked}
				<Icon icon={faCheck}  />
			{/if}
		</span>
		{@render childrenProp?.()}
	{/snippet}
</MenubarPrimitive.CheckboxItem>
