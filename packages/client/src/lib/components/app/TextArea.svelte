<script lang="ts">
import { onMount } from "svelte";
import { Textarea } from "$lib/components/ui/textarea/index.js";

interface Props {
	id?: string;
	value: string;
	/** Kept for older callers; every field now uses the same look. */
	mode?: "primary" | "secondary";
	focus?: boolean;
	rows: number;
	required?: boolean;
	large?: boolean;
	placeholder?: string;
	ariaLabel?: string;
}

let {
	id,
	value = $bindable(""),
	focus,
	rows,
	required = false,
	large = false,
	placeholder = "",
	ariaLabel,
}: Props = $props();

let input = $state<HTMLTextAreaElement>(null);
onMount(() => {
	if (focus) input?.focus();
});
</script>

<Textarea
	bind:ref={input}
	bind:value
	{id}
	{rows}
	{required}
	{placeholder}
	aria-label={ariaLabel}
	class="[field-sizing:fixed] {large ? 'text-[17px]' : ''}"
/>
