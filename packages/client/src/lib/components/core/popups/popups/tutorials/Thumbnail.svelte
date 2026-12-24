<script lang="ts">
import { faList, faPlay, faVideo } from "@fortawesome/free-solid-svg-icons";
import { _ } from "svelte-i18n";
import type { TutorialItem } from "$education/tutorials";
import { Icon } from "$lib/components/ui/icon/index.js";

interface Props {
	name: string;
	item: TutorialItem[] | string;
	onclick: () => void;
	/** A row with a small picture next to the name */
	compact?: boolean;
}
let { name, item, onclick, compact = false }: Props = $props();

function getThumbnail(item: TutorialItem[] | string) {
	if (typeof item === "string") {
		return `https://img.youtube.com/vi/${item}/0.jpg`;
	}
	return `https://img.youtube.com/vi/${item[0].video}/0.jpg`;
}
</script>

<button class="thumb group" class:compact {onclick}>
	<span class="frame">
		<img class="aspect-video w-full object-cover" src={getThumbnail(item)} alt="" />
		<span class="play" aria-hidden="true"><Icon icon={faPlay} class="{compact ? 'size-3' : 'size-4'} translate-x-px" /></span>
		{#if typeof item !== "string" && !compact}
			<span class="count"><Icon icon={faList} class="size-3" />{item.length}</span>
		{/if}
	</span>
	<span class="flex items-center gap-2 text-left text-[14px] font-semibold">
		{#if !compact}
			<Icon icon={typeof item === "string" ? faVideo : faList} class="shrink-0 text-muted-foreground" />
		{/if}
		<span class={compact ? "line-clamp-2" : "truncate"}>{name}</span>
	</span>
</button>

<style>
	.thumb {
		display: flex;
		width: 100%;
		flex-direction: column;
		gap: 8px;
		border-radius: 20px;
		cursor: pointer;
		color: var(--foreground);
	}
	.compact {
		flex-direction: row;
		align-items: center;
		gap: 12px;
	}
	.compact .frame {
		width: 80px;
		flex-shrink: 0;
		border-radius: 12px;
	}
	.thumb:focus-visible {
		outline: none;
	}
	/* A pressable card, like the robot tiles on the start screen. */
	.frame {
		position: relative;
		display: block;
		overflow: hidden;
		border-radius: 16px;
		border: 2px solid var(--tile-edge);
		background: var(--surface-strong);
		box-shadow: 0 var(--tile-depth) 0 0 var(--tile-edge);
		transition:
			transform 150ms ease-out,
			box-shadow 150ms ease-out,
			border-color 150ms ease-out;
	}
	.thumb:hover .frame,
	.thumb:focus-visible .frame {
		border-color: var(--primary);
		transform: translateY(calc(var(--tile-lift) * -1));
		box-shadow: 0 calc(var(--tile-depth) + var(--tile-lift)) 0 0 var(--dominant-press);
	}
	.thumb:focus-visible .frame {
		outline: 3px solid var(--ring);
		outline-offset: 3px;
	}
	.thumb:active .frame {
		transform: translateY(var(--tile-depth));
		box-shadow: none;
	}
	.play {
		position: absolute;
		left: 50%;
		top: 50%;
		display: grid;
		place-items: center;
		width: 40px;
		height: 40px;
		translate: -50% -50%;
		border-radius: 9999px;
		background: var(--primary);
		color: var(--primary-foreground);
		box-shadow: 0 var(--key-depth) 0 0 var(--dominant-press);
		transition: scale 150ms ease-out;
	}
	.compact .play {
		width: 28px;
		height: 28px;
	}
	.thumb:hover .play {
		scale: 1.08;
	}
	.count {
		position: absolute;
		right: 8px;
		bottom: 8px;
		display: inline-flex;
		align-items: center;
		gap: 6px;
		padding: 2px 10px;
		border-radius: 9999px;
		background: rgb(31 54 66 / 0.85);
		color: #fff;
		font-size: 13px;
		font-weight: 600;
	}
</style>
