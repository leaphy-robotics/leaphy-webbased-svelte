<script lang="ts">
import {
	faBook,
	faMagnifyingGlass,
	faRotateRight,
	faWifi,
} from "@fortawesome/free-solid-svg-icons";
import { onMount } from "svelte";
import { _ } from "svelte-i18n";
import Library from "$components/app/Library.svelte";
import PanelHeader from "$components/app/PanelHeader.svelte";
import { Button } from "$lib/components/ui/button/index.js";
import * as Empty from "$lib/components/ui/empty/index.js";
import { Icon } from "$lib/components/ui/icon/index.js";
import * as InputGroup from "$lib/components/ui/input-group/index.js";
import { Skeleton } from "$lib/components/ui/skeleton/index.js";
import AppState from "$state/app.svelte";
import WorkspaceState from "$state/workspace.svelte";
import LibraryManager from "./LibraryManager.svelte";

let filter = $state("");
let status = $state<"loading" | "ready" | "error">(
	AppState.libraries.libraries.length ? "ready" : "loading",
);

async function load() {
	status = "loading";
	try {
		await AppState.libraries.query();
		status = "ready";
	} catch (e) {
		console.warn("Unable to load the library index", e);
		status = "error";
	}
}

onMount(() => {
	if (!AppState.libraries.libraries.length) load();
});

const visible = $derived(
	AppState.libraries.libraries
		.filter(({ name }) => name.toUpperCase().includes(filter.toUpperCase()))
		.slice(0, 100),
);
</script>

<div class="flex h-full w-full flex-col">
	<PanelHeader
		title={$_("LIBRARY_MANAGER")}
		icon={faBook}
		onclose={() => WorkspaceState.toggleSidePanel(LibraryManager)}
	/>

	<div class="border-b border-line p-4">
		<InputGroup.Root>
			<InputGroup.Addon><Icon icon={faMagnifyingGlass} class="text-muted-foreground" /></InputGroup.Addon>
			<InputGroup.Input
				bind:value={filter}
				placeholder={$_("SEARCH_PLACEHOLDER")}
				aria-label={$_("SEARCH_LIBRARIES")}
				disabled={status !== "ready"}
			/>
		</InputGroup.Root>
	</div>

	<div class="min-h-0 flex-1 overflow-y-auto" aria-busy={status === "loading"}>
		{#if status === "loading"}
			<ul class="divide-y divide-line" aria-hidden="true">
				{#each { length: 5 } as _}
					<li class="flex flex-col gap-3 p-4">
						<Skeleton class="h-5 w-2/3 rounded-md" />
						<Skeleton class="h-4 w-full rounded-md" />
						<Skeleton class="h-4 w-4/5 rounded-md" />
					</li>
				{/each}
			</ul>
		{:else if status === "error"}
			<Empty.Root class="p-6" role="alert">
				<Empty.Header>
					<Empty.Media variant="icon"><Icon icon={faWifi} /></Empty.Media>
					<Empty.Title>{$_("LIBRARIES_ERROR_TITLE")}</Empty.Title>
					<Empty.Description>{$_("LIBRARIES_ERROR")}</Empty.Description>
				</Empty.Header>
				<Empty.Content>
					<Button variant="outline" onclick={load}><Icon icon={faRotateRight} />{$_("TRY_AGAIN")}</Button>
				</Empty.Content>
			</Empty.Root>
		{:else if visible.length === 0}
			<Empty.Root class="p-6">
				<Empty.Header>
					<Empty.Media variant="icon"><Icon icon={faMagnifyingGlass} /></Empty.Media>
					<Empty.Title>{$_("LIBRARIES_EMPTY_TITLE")}</Empty.Title>
					<Empty.Description>{$_("LIBRARIES_EMPTY", { values: { filter } })}</Empty.Description>
				</Empty.Header>
			</Empty.Root>
		{:else}
			<ul class="divide-y divide-line">
				{#each visible as library (library.name)}
					<li><Library {library} /></li>
				{/each}
			</ul>
		{/if}
	</div>
</div>
