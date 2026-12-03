<script lang="ts">
import { faChevronRight } from "@fortawesome/free-solid-svg-icons";
import type { HTMLLiAttributes } from "svelte/elements";
import { Icon } from "$lib/components/ui/icon/index.js";

import { cn, type WithElementRef } from "$lib/utils.js";

let {
	ref = $bindable(null),
	class: className,
	children,
	...restProps
}: WithElementRef<HTMLLiAttributes> = $props();
</script>

<li
	bind:this={ref}
	data-slot="breadcrumb-separator"
	role="presentation"
	aria-hidden="true"
	class={cn("[&>svg]:size-3.5", className)}
	{...restProps}
>
	{#if children}
		{@render children?.()}
	{:else}
		<Icon icon={faChevronRight} class="cn-rtl-flip" />
	{/if}
</li>
