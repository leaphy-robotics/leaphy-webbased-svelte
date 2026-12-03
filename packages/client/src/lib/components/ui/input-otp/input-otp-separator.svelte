<script lang="ts">
import { faMinus } from "@fortawesome/free-solid-svg-icons";
import type { HTMLAttributes } from "svelte/elements";
import { Icon } from "$lib/components/ui/icon/index.js";

import type { WithElementRef } from "$lib/utils.js";
import { cn } from "$lib/utils.js";

let {
	ref = $bindable(null),
	class: className,
	children,
	...restProps
}: WithElementRef<HTMLAttributes<HTMLDivElement>> = $props();
</script>

<div
	bind:this={ref}
	data-slot="input-otp-separator"
	role="separator"
	class={cn("[&_svg:not([class*='size-'])]:size-4 flex items-center", className)}
	{...restProps}
>
	{#if children}
		{@render children?.()}
	{:else}
		<Icon icon={faMinus}  />
	{/if}
</div>
