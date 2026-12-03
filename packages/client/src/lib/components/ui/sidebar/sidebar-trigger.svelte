<script lang="ts">
import { faTableColumns } from "@fortawesome/free-solid-svg-icons";
import type { ComponentProps } from "svelte";

import { Button } from "$lib/components/ui/button/index.js";
import { Icon } from "$lib/components/ui/icon/index.js";
import { cn } from "$lib/utils.js";
import { useSidebar } from "./context.svelte.js";

let {
	ref = $bindable(null),
	class: className,
	onclick,
	...restProps
}: ComponentProps<typeof Button> & {
	onclick?: (e: MouseEvent) => void;
} = $props();

const sidebar = useSidebar();
</script>

<Button
	bind:ref
	data-sidebar="trigger"
	data-slot="sidebar-trigger"
	variant="ghost"
	size="icon-sm"
	class={cn(className)}
	type="button"
	onclick={(e) => {
		onclick?.(e);
		sidebar.toggle();
	}}
	{...restProps}
>
	<Icon icon={faTableColumns} class="cn-rtl-flip" />
	<span class="sr-only">Toggle Sidebar</span>
</Button>
