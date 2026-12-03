<script lang="ts">
import { _ } from "svelte-i18n";
import * as Select from "$lib/components/ui/select/index.js";
import { cn } from "$lib/utils.js";

interface Props {
	/** [translation key or label, value] pairs */
	options: [string, any][];
	full?: boolean;
	mode?: "primary" | "secondary";
	value: any;
	align?: "left" | "center";
	ariaLabel?: string;
	id?: string;
}
let {
	options,
	value = $bindable(),
	full = false,
	ariaLabel,
	id,
}: Props = $props();

// bits-ui works with string values, the callers pass anything.
const selectedIndex = $derived(
	String(options.findIndex(([, data]) => data === value)),
);
const label = $derived(
	$_(options.find(([, data]) => data === value)?.[0] || ""),
);
</script>

<Select.Root
	type="single"
	value={selectedIndex}
	onValueChange={(index) => (value = options[Number(index)]?.[1])}
>
	<Select.Trigger {id} aria-label={ariaLabel} class={cn(full ? "w-full" : "w-44")}>
		<span class="truncate">{label}</span>
	</Select.Trigger>
	<Select.Content>
		{#each options as [name], index (index)}
			<Select.Item value={String(index)} label={$_(name)} />
		{/each}
	</Select.Content>
</Select.Root>
