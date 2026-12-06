<script lang="ts">
import { faBookOpen } from "@fortawesome/free-solid-svg-icons";
import { getContext, onMount } from "svelte";
import { _ } from "svelte-i18n";
import Warning from "$components/core/popups/popups/Warning.svelte";
import { replaceWorkspace } from "$domain/blockly/blockly";
import { inFilter } from "$domain/robots";
import * as Empty from "$lib/components/ui/empty/index.js";
import { Icon } from "$lib/components/ui/icon/index.js";
import BlocklyState from "$state/blockly.svelte";
import PopupsState, { type PopupState } from "$state/popup.svelte";
import WorkspaceState from "$state/workspace.svelte";
import Windowed from "../Windowed.svelte";

interface Example {
	name: string;
	icon: string;
	sketch: () => Promise<{ default: Record<string, any> }>;
	boards: number[];
}

let examples = $state<Example[]>([]);
const visible = $derived(
	examples.filter(({ boards }) => inFilter(WorkspaceState.robot, boards)),
);

async function getExamples() {
	examples = await Promise.all(
		Object.values(import.meta.glob("$education/examples/*.ts")).map(
			async (module: () => Promise<{ default: Example }>) => {
				const example = await module();
				return example.default;
			},
		),
	);
}
onMount(getExamples);

const popupState = getContext<PopupState>("state");
async function loadExample(example: Example) {
	// Only ask when there's real work to lose: more than the start block, not yet saved
	const hasWork = (BlocklyState.workspace?.getAllBlocks(false).length ?? 0) > 1;
	if (hasWork && !WorkspaceState.saveState) {
		const ok = await PopupsState.open({
			component: Warning,
			data: {
				title: $_("EXAMPLE_REPLACE_TITLE", {
					values: { name: $_(example.name) },
				}),
				message: "EXAMPLE_REPLACE_DESC",
				confirm: "OPEN_EXAMPLE",
			},
			allowInteraction: false,
		});
		if (!ok) return;
	}
	popupState.close();
	const sketch = await example.sketch();
	replaceWorkspace(sketch.default, BlocklyState.workspace);
}
</script>

<Windowed title={$_("EXAMPLES")}>
	<div class="w-[760px] p-6">
		{#if visible.length === 0 && examples.length > 0}
			<Empty.Root>
				<Empty.Header>
					<Empty.Media variant="icon"><Icon icon={faBookOpen} /></Empty.Media>
					<Empty.Description>{$_("EXAMPLES_EMPTY")}</Empty.Description>
				</Empty.Header>
			</Empty.Root>
		{:else}
			<ul class="grid grid-cols-[repeat(auto-fill,minmax(160px,1fr))] gap-4">
				{#each visible as example}
					<li>
						<button
							class="group flex w-full cursor-pointer flex-col overflow-hidden rounded-2xl border border-(--key-edge) bg-raised text-left shadow-key-neutral transition-[transform,box-shadow,border-color] duration-150 hover:border-primary active:translate-y-(--key-depth) active:shadow-none"
							onclick={() => loadExample(example)}
						>
							<span class="flex aspect-[4/3] w-full items-center justify-center bg-surface">
								<img class="max-h-[70%] max-w-[70%] object-contain" src={example.icon} alt="" />
							</span>
							<span class="px-4 py-3 font-semibold">{$_(example.name)}</span>
						</button>
					</li>
				{/each}
			</ul>
		{/if}
	</div>
</Windowed>
