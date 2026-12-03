<script lang="ts">
import { onMount } from "svelte";
import { Input } from "$lib/components/ui/input/index.js";
import { cn } from "$lib/utils.js";

interface Props {
	id?: string;
	placeholder?: string;
	value: string | number;
	/** Kept for older callers; every field now uses the same look. */
	mode?: "primary" | "secondary" | "background";
	rounded?: boolean;
	focus?: boolean;
	required?: boolean;
	type?: string;
	min?: number;
	max?: number;
	step?: number;
	input?: HTMLInputElement;
	suggestions?: string[];
	large?: boolean;
	ariaLabel?: string;
	class?: string;
}

let {
	id,
	placeholder,
	value = $bindable(),
	focus,
	required,
	type = "text",
	min,
	max,
	step,
	input = $bindable(null),
	suggestions = [],
	large = false,
	ariaLabel,
	class: className,
}: Props = $props();

const listId = `suggestions-${Math.random().toString(36).slice(2)}`;

onMount(() => {
	if (focus) input?.focus();
});
</script>

<Input
	bind:ref={input}
	bind:value
	{id}
	{type}
	{min}
	{max}
	{step}
	{placeholder}
	{required}
	aria-label={ariaLabel}
	list={suggestions.length > 0 ? listId : undefined}
	class={cn(large && "h-14 text-[17px]", className)}
/>
{#if suggestions.length > 0}
	<datalist id={listId}>
		{#each suggestions as suggestion}<option value={suggestion}></option>{/each}
	</datalist>
{/if}
