<script lang="ts">
import type { IconDefinition } from "@fortawesome/free-solid-svg-icons";
import type { SVGAttributes } from "svelte/elements";
import { cn } from "$lib/utils.js";

type Props = SVGAttributes<SVGSVGElement> & {
	icon: IconDefinition;
	/** Text for screen readers when the icon carries meaning on its own. */
	label?: string;
	spin?: boolean;
};

let {
	icon,
	label,
	spin = false,
	class: className,
	...restProps
}: Props = $props();

const [width, height, , , path] = $derived(icon.icon);
const paths = $derived(Array.isArray(path) ? path : [path]);
</script>

<svg
	data-slot="icon"
	xmlns="http://www.w3.org/2000/svg"
	viewBox="0 0 {width} {height}"
	fill="currentColor"
	class={cn("inline-block size-4 shrink-0 overflow-visible", spin && "animate-spin", className)}
	role={label ? "img" : undefined}
	aria-label={label}
	aria-hidden={label ? undefined : "true"}
	focusable="false"
	{...restProps}
>
	{#each paths as d}<path {d} />{/each}
</svg>
