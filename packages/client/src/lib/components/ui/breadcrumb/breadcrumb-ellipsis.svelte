<script lang="ts">
import { faEllipsis } from "@fortawesome/free-solid-svg-icons";
import type { HTMLAttributes } from "svelte/elements";
import { Icon } from "$lib/components/ui/icon/index.js";

import { cn, type WithElementRef, type WithoutChildren } from "$lib/utils.js";

let {
	ref = $bindable(null),
	class: className,
	...restProps
}: WithoutChildren<WithElementRef<HTMLAttributes<HTMLSpanElement>>> = $props();
</script>

<span
	bind:this={ref}
	data-slot="breadcrumb-ellipsis"
	role="presentation"
	aria-hidden="true"
	class={cn("size-5 [&>svg]:size-4 flex items-center justify-center", className)}
	{...restProps}
>
	<Icon icon={faEllipsis}  />
	<span class="sr-only">More</span>
</span>
