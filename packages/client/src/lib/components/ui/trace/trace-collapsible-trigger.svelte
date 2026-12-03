<script lang="ts">
import { faChevronRight } from "@fortawesome/free-solid-svg-icons";
import type { Collapsible as CollapsiblePrimitive } from "bits-ui";
import * as Collapsible from "$lib/components/ui/collapsible/index.js";
import { Icon } from "$lib/components/ui/icon/index.js";

import { cn, type WithoutChild } from "$lib/utils.js";
import TraceIcon from "./trace-icon.svelte";

let {
	ref = $bindable(null),
	class: className,
	children,
	...restProps
}: WithoutChild<CollapsiblePrimitive.TriggerProps> = $props();
</script>

<Collapsible.Trigger
	bind:ref
	data-slot="trace-collapsible-trigger"
	class={cn(
		"gap-1 rounded-md focus-visible:ring-4 focus-visible:ring-ring/30 group/trace-collapsible-trigger flex w-fit max-w-full min-w-0 cursor-pointer items-center text-left text-muted-foreground transition-colors outline-none hover:text-foreground has-[[data-status=error]]:text-destructive",
		className
	)}
	{...restProps}
>
	{@render children?.()}
	<TraceIcon class="transition-transform group-aria-expanded/trace-collapsible-trigger:rotate-90">
		<Icon icon={faChevronRight}  />
	</TraceIcon>
</Collapsible.Trigger>
