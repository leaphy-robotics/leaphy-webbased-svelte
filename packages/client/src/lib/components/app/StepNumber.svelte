<script lang="ts" module>
export type StepState = "todo" | "active" | "done" | "locked";
</script>

<script lang="ts">
import { faCheck, faLock } from "@fortawesome/free-solid-svg-icons";
import { Icon } from "$lib/components/ui/icon/index.js";


interface Props {
	number: number;
	state: StepState;
	compact?: boolean;
}
const { number, state, compact = false }: Props = $props();

const stateClasses: Record<StepState, string> = {
	todo: "border-2 border-line bg-raised text-muted-foreground",
	active: "bg-primary text-primary-foreground shadow-[0_2px_0_0_var(--dominant-press)]",
	done: "bg-success text-white",
	locked: "border-2 border-dashed border-line bg-surface text-muted-foreground",
};
</script>

<span class="grid shrink-0 place-items-center rounded-full font-bold tabular-nums transition-colors duration-150 {compact ? 'size-8 text-[13px]' : 'size-10 text-[15px]'} {stateClasses[state]}">
	{#if state === "done"}
		<Icon icon={faCheck} class={compact ? "size-3.5" : "size-4"} />
	{:else if state === "locked"}
		<Icon icon={faLock} class="size-3" />
	{:else}
		{number}
	{/if}
</span>
