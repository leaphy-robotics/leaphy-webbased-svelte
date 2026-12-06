<script lang="ts">
import {
	faCaretDown,
	faCaretRight,
	faFile,
	faFolder,
	type IconDefinition,
} from "@fortawesome/free-solid-svg-icons";
import { _ } from "svelte-i18n";
import { Icon } from "$lib/components/ui/icon/index.js";
import Tree from "./Tree.svelte";
import type { Tree as TreeType } from "./Tree.types";

interface Props {
	tree: TreeType;
	selected: string[] | null;
	onselect: (selection: string[]) => void;
	oncreate: (path: string[], type: "file" | "folder") => void;
	indent?: number;
}
let { tree, selected, indent = 0, onselect, oncreate }: Props = $props();

let open = $state(!!selected);
function interact() {
	open = !open;
}

function createFile() {
	oncreate([], "file");
}
function createFolder() {
	oncreate([], "folder");
}
</script>

<div class="flex flex-col">
	<div class="relative">
		<button
			class="flex min-h-8 w-full cursor-pointer items-center gap-1 border-none bg-raised text-left text-foreground transition-colors duration-150 hover:bg-surface focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
			style:padding-left={`${indent}px`}
			aria-expanded={open}
			onclick={interact}
		>
			<Icon icon={open ? faCaretDown : faCaretRight} class="size-3.5 text-muted-foreground" />
			<span>{tree.name}</span>
		</button>
		{#snippet treeAction(icon: IconDefinition, label: string, onclick: () => void)}
			<button class="cursor-pointer rounded-sm border-none bg-transparent p-1 text-muted-foreground transition-colors duration-150 hover:bg-surface-strong hover:text-dominant focus-visible:outline-2 focus-visible:outline-ring" aria-label={label} title={label} {onclick}>
				<Icon {icon} class="size-3.5" />
			</button>
		{/snippet}
		<div class="flex absolute right-1.5 top-1/2 -translate-y-1/2 gap-1 text-xs">
			{@render treeAction(faFile, $_("CREATE_FILE"), createFile)}
			{@render treeAction(faFolder, $_("CREATE_FOLDER"), createFolder)}
		</div>
	</div>
	{#if open}
		<div>
			{#each tree.contents as item (item)}
				{#if typeof item === "string"}
					<button
						class="flex min-h-8 w-full cursor-pointer items-center gap-1 border-none text-left transition-colors duration-150 hover:bg-surface focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring
							{selected?.at(0) === item ? 'bg-surface-strong font-semibold text-dominant' : 'bg-raised text-foreground'}"
						aria-current={selected?.at(0) === item ? 'true' : undefined}
						style:padding-left={`${indent + 25}px`}
						onclick={() => onselect([item])}
					>{item}</button>
				{:else}
					<Tree
						tree={item}
						selected={selected?.at(0) === item.name ? selected.slice(1) : null}
						indent={indent + 25}
						onselect={(selection: string[]) => onselect([item.name, ...selection])}
						oncreate={(path: string[], type: "file"|"folder") => oncreate([item.name, ...path], type)}
					/>
				{/if}
			{/each}
		</div>
	{/if}
</div>
