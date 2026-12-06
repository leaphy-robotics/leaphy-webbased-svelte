<script lang="ts">
import { faUsb } from "@fortawesome/free-brands-svg-icons";
import { faSpinner } from "@fortawesome/free-solid-svg-icons";
import { onMount, type Snippet } from "svelte";
import { _ } from "svelte-i18n";
import { Icon } from "$lib/components/ui/icon/index.js";
import RobotRestoreState from "$state/robotRestore.svelte";
import { Prompt } from "$state/serial.svelte";

interface Props {
	selected: boolean;
	onselect: () => void;
	name: string;
}
let { selected, onselect, name }: Props = $props();

onMount(async () => {
	await RobotRestoreState.getProgram(Prompt.NEVER);
});
</script>

{#snippet row(title: string, meta: string | null, media: Snippet)}
	<label class="robot-row">
		<input type="radio" {name} class="sr-only" value="robot" checked={selected} onchange={onselect} aria-labelledby="{name}-robot-title" aria-describedby={meta ? `${name}-robot-meta` : undefined} />
		<span class="flex size-9 shrink-0 items-center justify-center">{@render media()}</span>
		<span class="flex min-w-0 flex-1 flex-col">
			<span id="{name}-robot-title" class="title truncate">{title}</span>
			{#if meta}<span id="{name}-robot-meta" class="truncate text-[13px] text-muted-foreground">{meta}</span>{/if}
		</span>
	</label>
{/snippet}

{#if RobotRestoreState.program}
	{#await RobotRestoreState.program}
		{#snippet spinner()}<Icon icon={faSpinner} class="size-5 animate-spin text-dominant" />{/snippet}
		{@render row($_("LOADING_ROBOT"), null, spinner)}
	{:then result}
		{#if result}
			{@const robot = result.robot}
			{#snippet robotIcon()}<img class="size-10 object-contain" src={robot.icon} alt="" />{/snippet}
			{@render row($_("PROGRAM_STORED", { values: { robot: robot.name } }), $_("PROGRAM_STORED_DESCRIPTION"), robotIcon)}
		{/if}
	{/await}
{:else}
	{#snippet usb()}<Icon icon={faUsb} class="size-5 text-dominant" />{/snippet}
	{@render row($_("CONNECT_TO_RESTORE"), null, usb)}
{/if}

<style>
	.robot-row {
		display: flex;
		align-items: center;
		gap: 12px;
		min-height: 52px;
		padding: 4px 20px 4px 14px;
		border-radius: 9999px;
		background: var(--surface-strong);
		border: 2px solid transparent;
		cursor: pointer;
		transition:
			background-color 150ms ease-out,
			border-color 150ms ease-out;
	}
	.robot-row:hover {
		background: color-mix(in srgb, var(--ink) 11%, var(--bg));
	}
	.robot-row:has(input:checked) {
		background: var(--raised);
		border-color: var(--primary);
	}
	.robot-row:has(input:focus-visible) {
		box-shadow: 0 0 0 4px color-mix(in srgb, var(--ring) 30%, transparent);
	}
	.title {
		font-weight: 600;
	}
</style>
