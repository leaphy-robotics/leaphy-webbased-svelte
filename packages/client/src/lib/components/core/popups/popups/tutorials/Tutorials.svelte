<script lang="ts">
import { faArrowLeft, faArrowRight } from "@fortawesome/free-solid-svg-icons";
import { onMount } from "svelte";
import { _, locale } from "svelte-i18n";
import Windowed from "$components/core/popups/Windowed.svelte";
import type { Tutorial } from "$education/tutorials";
import { getTutorials, type TutorialItem } from "$education/tutorials";
import { Button } from "$lib/components/ui/button/index.js";
import { Icon } from "$lib/components/ui/icon/index.js";
import WorkspaceState from "$state/workspace.svelte";
import Thumbnail from "./Thumbnail.svelte";

let tutorial = $state<Tutorial | null>(null);
let playlist = $derived(Array.isArray(tutorial?.item) ? tutorial?.item : null);
let currentItem = $derived(playlist?.find((item) => item.video === video));
let currentIndex = $derived(
	playlist && currentItem ? playlist.indexOf(currentItem) : -1,
);
let video = $state<string>();

interface Props {
	initialTutorial?: Tutorial;
}
let { initialTutorial }: Props = $props();

onMount(() => {
	if (initialTutorial) {
		setTutorial(initialTutorial);
	}
});

function setTutorial(item: Tutorial) {
	tutorial = item;
	if (typeof item.item === "string") {
		video = item.item;
	} else {
		video = item.item[0].video;
	}
}

function next() {
	if (!playlist || !currentItem) return;
	if (playlist.indexOf(currentItem) < playlist.length - 1) {
		video = playlist[playlist.indexOf(currentItem) + 1].video;
	}
}

function previous() {
	if (!playlist || !currentItem) return;
	if (playlist.indexOf(currentItem) > 0) {
		video = playlist[playlist.indexOf(currentItem) - 1].video;
	}
}
</script>

<Windowed title={tutorial?.name || $_("TUTORIALS")}>
	{#if !video}
		<!-- Same 16:9 box as a playing video, so the window doesn't jump in size -->
		<ul class="grid h-[360px] w-[640px] max-w-full grid-cols-3 content-start gap-x-4 gap-y-6 overflow-y-auto p-6">
			{#each getTutorials($locale, WorkspaceState.robot) as tutorial}
				<li><Thumbnail name={tutorial.name} item={tutorial.item} onclick={() => setTutorial(tutorial)} /></li>
			{/each}
		</ul>
	{:else}
		<div class="flex w-[640px] max-w-full flex-col">
			<iframe class="block aspect-video w-full bg-[#1f3642]" credentialless allowfullscreen src="https://www.youtube.com/embed/{video}?autoplay=1" frameborder="0" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" referrerpolicy="strict-origin-when-cross-origin" title={currentItem?.name ?? tutorial?.name ?? "video"}></iframe>

			{#if playlist}
				<!-- Playlist controls sit under the video, so nothing hangs off the window's edge -->
				<div class="flex items-center gap-4 border-t border-line px-4 py-3">
					<Button variant="outline" size="icon" onclick={previous} disabled={currentIndex <= 0} aria-label={$_("PREVIOUS")} title={$_("PREVIOUS")}>
						<Icon icon={faArrowLeft} />
					</Button>
					<div class="flex min-w-0 flex-1 flex-col items-center gap-2" aria-live="polite">
						<span class="max-w-full truncate text-center font-semibold">
							<span class="tabular-nums text-muted-foreground">{currentIndex + 1}/{playlist.length}</span>
							{currentItem?.name}
						</span>
						<ol class="flex items-center gap-2" aria-hidden="true">
							{#each playlist as item, index (item.video)}
								<li>
									<button
										class="block h-2 rounded-full transition-[width,background-color] duration-200 {index === currentIndex ? 'w-6 bg-dominant' : 'w-2 bg-line hover:bg-[color-mix(in_srgb,var(--ink)_35%,var(--bg))]'}"
										tabindex="-1"
										onclick={() => (video = item.video)}
									></button>
								</li>
							{/each}
						</ol>
					</div>
					<Button size="icon" onclick={next} disabled={currentIndex >= playlist.length - 1} aria-label={$_("NEXT")} title={$_("NEXT")}>
						<Icon icon={faArrowRight} />
					</Button>
				</div>
			{/if}
		</div>
	{/if}
</Windowed>
