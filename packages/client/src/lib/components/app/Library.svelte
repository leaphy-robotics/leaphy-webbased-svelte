<script lang="ts">
import { faCheck, faPlus, faTrash } from "@fortawesome/free-solid-svg-icons";
import { _ } from "svelte-i18n";
import { Badge } from "$lib/components/ui/badge/index.js";
import { Button } from "$lib/components/ui/button/index.js";
import { Icon } from "$lib/components/ui/icon/index.js";
import AppState, { type Library } from "$state/app.svelte";
import Select from "./Select.svelte";

interface Props {
	library: Library;
}
const { library }: Props = $props();

let version = $state(library.versions[0]);
const isInstalled = $derived(
	!!AppState.libraries.installed.find(([name]) => name === library.name),
);

function interact() {
	if (isInstalled)
		return (AppState.libraries.installed = AppState.libraries.installed.filter(
			([name]) => name !== library.name,
		));

	AppState.libraries.installed.push([library.name, version]);
}
</script>

<article class="flex flex-col gap-3 p-4">
	<header class="flex items-start justify-between gap-3">
		<div class="min-w-0">
			<h3 class="truncate text-[15px] font-semibold tracking-normal">{library.name}</h3>
			<p class="truncate text-[13px] text-muted-foreground">{$_("ATTRIBUTION")} {library.author}</p>
		</div>
		{#if isInstalled}
			<Badge class="bg-[color-mix(in_srgb,var(--success)_14%,var(--bg))] text-success"><Icon icon={faCheck} />{$_("INSTALLED")}</Badge>
		{/if}
	</header>
	{#if library.paragraph}
		<p class="line-clamp-3 whitespace-pre-line text-[13px] leading-relaxed text-muted-foreground">{library.paragraph}</p>
	{/if}
	<div class="flex flex-wrap items-center gap-2">
		{#if !isInstalled}
			<Select options={library.versions.map((e) => [e, e])} bind:value={version} ariaLabel={$_("LIBRARY_VERSION")} />
			<Button size="sm" variant="outline" onclick={interact}><Icon icon={faPlus} />{$_("INSTALL_LIBRARY")}</Button>
		{:else}
			<Button size="sm" variant="ghost" onclick={interact}><Icon icon={faTrash} />{$_("UNINSTALL_LIBRARY")}</Button>
		{/if}
	</div>
</article>
