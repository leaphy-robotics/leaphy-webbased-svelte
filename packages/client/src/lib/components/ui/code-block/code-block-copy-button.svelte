<script lang="ts">
import { faCheck, faCopy } from "@fortawesome/free-solid-svg-icons";
import { onDestroy } from "svelte";

import { Button, type ButtonProps } from "$lib/components/ui/button/index.js";
import { Icon } from "$lib/components/ui/icon/index.js";
import { cn } from "$lib/utils.js";

let {
	ref = $bindable(null),
	class: className,
	value,
	variant = "ghost",
	size = "icon-xs",
	onclick,
	...restProps
}: Omit<ButtonProps, "onclick"> & {
	value: string;
	onclick?: (e: MouseEvent) => void;
} = $props();

let copied = $state(false);
let timeout: ReturnType<typeof setTimeout> | undefined;

function copy() {
	navigator.clipboard
		.writeText(value)
		.then(() => {
			copied = true;
			clearTimeout(timeout);
			timeout = setTimeout(() => (copied = false), 2000);
		})
		.catch(() => {});
}

onDestroy(() => clearTimeout(timeout));
</script>

<Button
	bind:ref
	data-slot="code-block-copy-button"
	data-copied={copied || undefined}
	{variant}
	{size}
	aria-label={copied ? "Copied" : "Copy"}
	class={cn(className)}
	onclick={(e) => {
		onclick?.(e);
		copy();
	}}
	{...restProps}
>
	{#if copied}
		<Icon icon={faCheck}  />
	{:else}
		<Icon icon={faCopy}  />
	{/if}
</Button>
<span aria-live="polite" class="sr-only">{copied ? "Copied" : ""}</span>
