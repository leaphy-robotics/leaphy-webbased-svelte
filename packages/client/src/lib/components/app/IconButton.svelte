<script lang="ts">
/** An icon-only button that always has an accessible name and a matching tooltip. */
import type { IconDefinition } from "@fortawesome/free-solid-svg-icons";
import type { HTMLButtonAttributes } from "svelte/elements";
import {
	Button,
	type ButtonSize,
	type ButtonVariant,
} from "$lib/components/ui/button/index.js";
import { Icon } from "$lib/components/ui/icon/index.js";
import * as Tooltip from "$lib/components/ui/tooltip/index.js";

type Props = Omit<HTMLButtonAttributes, "children"> & {
	icon: IconDefinition | string;
	/** What the button does, e.g. "Undo". Used as aria-label and tooltip. */
	label: string;
	variant?: ButtonVariant;
	size?: ButtonSize;
	side?: "top" | "bottom" | "left" | "right";
	active?: boolean;
	iconClass?: string;
};

const {
	icon,
	label,
	variant = "ghost",
	size = "icon-sm",
	side = "bottom",
	active,
	iconClass = "",
	class: className,
	...restProps
}: Props = $props();

// shadcn's Button accepts both button and anchor attributes; ours are button-only.
const rest = $derived(restProps as Record<string, unknown>);
</script>

<Tooltip.Root>
	<Tooltip.Trigger>
		{#snippet child({ props })}
			<Button
				{...props}
				{...rest}
				{variant}
				{size}
				class={className}
				data-active={active ? "true" : undefined}
				aria-label={label}
			>
				{#if typeof icon === "string"}
					<img src={icon} alt="" aria-hidden="true" class="size-4 {iconClass}" />
				{:else}
					<Icon {icon} class="size-4 {iconClass}" />
				{/if}
			</Button>
		{/snippet}
	</Tooltip.Trigger>
	<Tooltip.Content {side}>{label}</Tooltip.Content>
</Tooltip.Root>
