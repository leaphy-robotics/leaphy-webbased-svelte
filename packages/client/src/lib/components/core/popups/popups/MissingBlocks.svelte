<script lang="ts">
import { faPuzzlePiece, faUpload } from "@fortawesome/free-solid-svg-icons";
import { getContext } from "svelte";
import { _ } from "svelte-i18n";
import BlockPreview from "$components/app/BlockPreview.svelte";
import DialogLayout from "$components/app/DialogLayout.svelte";
import {
	type MissingBlock,
	REQUIREMENT_KINDS,
	type RequirementKind,
} from "$domain/blockly/requiredBlocks";
import { Button } from "$lib/components/ui/button/index.js";
import { Icon } from "$lib/components/ui/icon/index.js";
import type { PopupState } from "$state/popup.svelte";

interface Props {
	/** Blocks the program is missing */
	missing: MissingBlock[];
}

const { missing }: Props = $props();

const popupState = getContext<PopupState>("state");

/** Why the blocks of each kind are needed */
const DESCRIPTIONS: Record<RequirementKind, string> = {
	setup: "MISSING_BLOCKS_SETUP",
	show: "MISSING_BLOCKS_SHOW",
	update: "MISSING_BLOCKS_UPDATE",
};

const sections = $derived(
	REQUIREMENT_KINDS.map((kind) => ({
		kind,
		blocks: missing.filter((item) => item.kind === kind),
	})).filter(({ blocks }) => blocks.length > 0),
);

// Without a required block the program doesn't work at all, so it can't be uploaded
const blocked = $derived(missing.some((item) => item.required));
</script>

<DialogLayout title={$_("MISSING_BLOCKS_TITLE")} icon={faPuzzlePiece} tone={blocked ? "danger" : "warning"} width="w-[560px]">
	<div class="flex flex-col gap-4">
		{#each sections as { kind, blocks } (kind)}
			<section class="flex flex-col gap-3 rounded-2xl bg-surface p-4">
				<p class="font-medium">{$_(DESCRIPTIONS[kind], { values: { count: blocks.length } })}</p>
				<div class="flex flex-wrap items-center gap-3">
					{#each blocks as { block } (block.type)}
						<BlockPreview {block} />
					{/each}
				</div>
			</section>
		{/each}
		{#if !blocked}
			<p class="text-muted-foreground">{$_("MISSING_BLOCKS_UPLOAD_ANYWAY")}</p>
		{/if}
	</div>
	{#snippet footer()}
		{#if blocked}
			<Button onclick={() => popupState.close(false)}>{$_("OK")}</Button>
		{:else}
			<Button variant="ghost" onclick={() => popupState.close(false)}>{$_("CANCEL")}</Button>
			<Button onclick={() => popupState.close(true)}><Icon icon={faUpload} />{$_("UPLOAD")}</Button>
		{/if}
	{/snippet}
</DialogLayout>
