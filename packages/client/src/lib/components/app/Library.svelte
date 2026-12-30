<script lang="ts">
import {
	faCheck,
	faCircleExclamation,
	faPlus,
	faSpinner,
	faTrash,
} from "@fortawesome/free-solid-svg-icons";
import { _ } from "svelte-i18n";
import { CompileError, compiler, getBoard } from "$domain/compile";
import { Badge } from "$lib/components/ui/badge/index.js";
import { Button } from "$lib/components/ui/button/index.js";
import { Icon } from "$lib/components/ui/icon/index.js";
import { Progress } from "$lib/components/ui/progress/index.js";
import * as Select from "$lib/components/ui/select/index.js";
import AppState, { type Library } from "$state/app.svelte";

interface Props {
	library: Library;
}
const { library }: Props = $props();

let chosenVersion = $state<string>();
// The version that is already compiled doesn't have to be downloaded, otherwise the newest
const version = $derived.by(() => {
	if (chosenVersion) return chosenVersion;
	const ready = compiler.readyVersion(getBoard().fqbn, library.name);
	return library.versions.includes(ready) ? ready : library.versions[0];
});
const isInstalled = $derived(
	!!AppState.libraries.installed.find(([name]) => name === library.name),
);

const progress = $derived(AppState.libraries.installing.get(library.name));
const error = $derived(AppState.libraries.failed.get(library.name));
// A library doesn't always say which other library it needs
const errorText = $derived.by(() => {
	if (!(error instanceof CompileError)) return $_("LIBRARY_DOWNLOAD_FAILED");
	const values = {
		board: getBoard().name,
		file: error.message.match(/fatal error: (.+?): No such file/)?.[1],
	};
	return values.file
		? $_("LIBRARY_NEEDS_FILE", { values })
		: $_("LIBRARY_INCOMPATIBLE", { values });
});

function install() {
	AppState.libraries.add(library.name, version, getBoard().fqbn);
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
			<Select.Root type="single" bind:value={() => version, (value) => (chosenVersion = value)} disabled={!!progress}>
				<Select.Trigger size="sm" class="w-44" aria-label={$_("LIBRARY_VERSION")}>
					<span class="truncate">{version}</span>
				</Select.Trigger>
				<Select.Content>
					{#each library.versions as option (option)}
						<Select.Item value={option} label={option} />
					{/each}
				</Select.Content>
			</Select.Root>
			<Button size="sm" variant="outline" onclick={install} disabled={!!progress}>
				{#if progress}
					<Icon icon={faSpinner} class="animate-spin" />{$_("INSTALLING_LIBRARY")}
				{:else}
					<Icon icon={faPlus} />{$_("INSTALL_LIBRARY")}
				{/if}
			</Button>
		{:else}
			<Button size="sm" variant="ghost" onclick={() => AppState.libraries.remove(library.name)}><Icon icon={faTrash} />{$_("UNINSTALL_LIBRARY")}</Button>
		{/if}
	</div>
	{#if progress}
		<div class="flex flex-col gap-2" role="status">
			<Progress value={progress.compiled} max={progress.total || 1} aria-label={$_("INSTALLING_LIBRARY")} />
			<p class="text-[13px] text-muted-foreground">{$_("INSTALLING_LIBRARY_INFO")}</p>
		</div>
	{:else if error}
		<div class="flex flex-col gap-2 text-[13px]" role="alert">
			<p class="flex items-start gap-2 font-medium text-danger">
				<Icon icon={faCircleExclamation} class="mt-0.5" />
				<span>{errorText}</span>
			</p>
			{#if error instanceof CompileError}
				<details>
					<summary class="cursor-pointer font-semibold text-muted-foreground">{$_("SHOW_DETAILS")}</summary>
					<pre class="mt-2 max-h-48 overflow-auto rounded-xl border border-line bg-surface p-3 font-mono text-[12px] wrap-anywhere whitespace-pre-wrap">{error.message}</pre>
				</details>
			{/if}
		</div>
	{/if}
</article>
