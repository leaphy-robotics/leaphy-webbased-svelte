<script lang="ts" module>
import type { IconDefinition } from "@fortawesome/free-solid-svg-icons";

export interface Reading {
	icon: IconDefinition;
	text: string;
	/** The number the block returns, as opposed to something leading up to it */
	strong?: boolean;
	/** Not known yet */
	muted?: boolean;
}
</script>

<script lang="ts">
/** The readings under a sensor animation: what the sensor measures right now. */
import { Icon } from "$lib/components/ui/icon/index.js";

const { items }: { items: Reading[] } = $props();
</script>

<div class="flex items-center {items.length > 1 ? 'justify-between' : 'justify-end'} gap-4 border-t border-line px-4 py-3 text-sm font-medium tabular-nums">
	{#each items as item}
		<span
			class="flex items-center gap-2 {item.strong ? 'text-base font-semibold' : ''} {item.muted || !item.strong ? 'text-muted-foreground' : ''}"
		>
			<Icon icon={item.icon} class="size-4" />
			{item.text}
		</span>
	{/each}
</div>
