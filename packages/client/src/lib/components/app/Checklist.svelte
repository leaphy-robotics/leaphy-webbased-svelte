<script lang="ts" module>
export interface ChecklistItem {
	label: string;
	done: boolean;
}
</script>

<script lang="ts">
import { faCheck } from "@fortawesome/free-solid-svg-icons";
import { Icon } from "$lib/components/ui/icon/index.js";


interface Props {
	items: ChecklistItem[];
}
const { items }: Props = $props();

// The first unfinished item is what the user should do now
const currentIndex = $derived(items.findIndex((item) => !item.done));
</script>

<ul class="m-0 flex list-none flex-col gap-1 p-0 text-left text-[14px]">
	{#each items as item, index}
		<li
			class="flex items-start gap-3 rounded-xl px-3 py-2 transition-colors duration-150
				{index === currentIndex ? 'bg-[color-mix(in_srgb,var(--dominant)_10%,var(--raised))] font-semibold text-foreground' : ''}"
			aria-current={index === currentIndex ? "step" : undefined}
		>
			<span
				class="mt-0.5 grid size-5 shrink-0 place-items-center rounded-full border-2
					{item.done ? 'border-success bg-success text-white' : index === currentIndex ? 'border-dominant' : 'border-line'}"
			>
				{#if item.done}<Icon icon={faCheck} class="size-2.5" />{/if}
			</span>
			<span class={item.done ? "text-muted-foreground line-through" : ""}>{item.label}</span>
		</li>
	{/each}
</ul>
