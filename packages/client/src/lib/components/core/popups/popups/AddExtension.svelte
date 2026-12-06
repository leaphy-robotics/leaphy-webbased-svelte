<script lang="ts">
import { faUsb } from "@fortawesome/free-brands-svg-icons";
import {
	faArrowLeft,
	faCheck,
	faExclamationTriangle,
	faMicrochip,
	faPlus,
	faXmark,
} from "@fortawesome/free-solid-svg-icons";
import { getMainWorkspace, type WorkspaceSvg } from "blockly";
import { getContext } from "svelte";
import { _ } from "svelte-i18n";
import ExtensionBanner from "$components/app/ExtensionBanner.svelte";
import Extensions, { extensions } from "$domain/blockly/extensions.svelte.js";
import { inFilter, robots } from "$domain/robots";
import { Button } from "$lib/components/ui/button/index.js";
import { Icon } from "$lib/components/ui/icon/index.js";
import type { PopupState } from "$state/popup.svelte";
import SerialState, { Prompt } from "$state/serial.svelte";

const boardOptions = [robots.l_nano, robots.l_nano_esp32];
let enabled = $state(false);

function selectBoard(id: string) {
	SerialState.board = robots[id];
	enabled = true;
}

let board = $derived(SerialState.board || robots.l_nano);
let availableExtensions = $derived(
	extensions.filter((e) => inFilter(board, e.boards)),
);

let incompatibleExtensions = $derived(
	Extensions.enabled
		.map((e) => extensions.find((ext) => ext.id === e))
		.filter((e) => e && !inFilter(board, e.boards)),
);

let showList = $derived(!!SerialState.port || enabled);

function getColor(theme: string) {
	return (getMainWorkspace() as WorkspaceSvg).getTheme().categoryStyles[theme]
		.colour;
}

const primaryColor =
	getComputedStyle(document.body).getPropertyValue("--primary").trim() ||
	"#06778f";

const popupState = getContext<PopupState>("state");
function back() {
	popupState.close();
}

function toggle(extension: string) {
	Extensions.toggle(extension);
	back();
}
</script>

{#snippet card(extension: (typeof extensions)[number], incompatible: boolean)}
	{@const isEnabled = Extensions.isEnabled(extension.id)}
	{@const color = getColor(extension.style)}
	<article aria-label={$_(extension.name)} class="flex flex-col overflow-hidden rounded-3xl border border-line bg-raised shadow-card">
		<div class="relative border-b border-line">
			<ExtensionBanner id={extension.id} {color} muted={incompatible} />
			{#if incompatible}
				<span class="badge text-danger">
					<Icon icon={faExclamationTriangle} />
					{$_("INCOMPATIBLE_PROJECT")}
				</span>
			{:else if isEnabled}
				<span class="badge text-success">
					<Icon icon={faCheck} />
					{$_("EXTENSION_ADDED")}
				</span>
			{/if}
		</div>
		<div class="flex flex-1 flex-col gap-2 p-6">
			<h3 class="text-[20px]">{$_(extension.name)}</h3>
			<p class="text-muted-foreground">{$_(extension.description)}</p>
		</div>
		<div class="flex px-6 pb-6">
			{#if isEnabled || incompatible}
				<Button variant="ghost" class="-ml-3 text-danger" onclick={() => toggle(extension.id)}>
					<Icon icon={faXmark} />{$_("REMOVE_EXTENSION")}
				</Button>
			{:else}
				<Button variant="outline" onclick={() => toggle(extension.id)}>
					<Icon icon={faPlus} />{$_("ADD_EXTENSION")}
				</Button>
			{/if}
		</div>
	</article>
{/snippet}

<div class="flex h-screen w-screen flex-col bg-background">
	<header class="flex h-16 shrink-0 items-center gap-4 border-b border-line bg-raised px-4">
		<Button variant="ghost" onclick={back}><Icon icon={faArrowLeft} />{$_("BACK")}</Button>
		<h1 class="flex-1 text-[23px]">{$_("EXTENSIONS")}</h1>
		{#if showList}
			<span class="flex items-center gap-2 pr-2 text-[13px] font-medium text-muted-foreground">
				<Icon icon={faMicrochip} />
				{board.name}
			</span>
		{/if}
	</header>

	{#if showList}
		<div class="flex-1 overflow-y-auto">
			<div class="flex flex-col gap-12 p-8">
				<div class="grid grid-cols-[repeat(auto-fill,minmax(300px,1fr))] gap-6">
					{#each availableExtensions as extension (extension.id)}
						{@render card(extension, false)}
					{/each}
				</div>

				{#if incompatibleExtensions.length > 0}
					<section class="flex flex-col gap-6">
						<div class="flex flex-col gap-1">
							<h2 class="flex items-center gap-2 text-[18px] text-danger">
								<Icon icon={faExclamationTriangle} />
								{$_("INCOMPATIBLE_EXTENSIONS")}
							</h2>
							<p class="text-muted-foreground">{$_("INCOMPATIBLE_EXTENSIONS_DESC")}</p>
						</div>
						<div class="grid grid-cols-[repeat(auto-fill,minmax(300px,1fr))] gap-6">
							{#each incompatibleExtensions as extension (extension.id)}
								{@render card(extension, true)}
							{/each}
						</div>
					</section>
				{/if}
			</div>
		</div>
	{:else}
		<!-- my-auto centres the card but keeps all of it reachable by scrolling on short screens -->
		<div class="flex flex-1 flex-col items-center overflow-y-auto p-8">
			<div class="my-auto flex w-full max-w-[560px] shrink-0 flex-col overflow-hidden rounded-3xl border border-line bg-raised shadow-card">
				<div class="border-b border-line"><ExtensionBanner id="connect" color={primaryColor} /></div>
				<div class="flex flex-col gap-6 p-8">
					<div class="flex flex-col gap-2">
						<h2>{$_("EXTENSIONS_CONNECT_TITLE")}</h2>
						<p class="text-muted-foreground">{$_("EXTENSIONS_CONNECT_DESC")}</p>
					</div>
					<Button size="lg" onclick={() => SerialState.connectWithFeedback(Prompt.MAYBE)}>
						<Icon icon={faUsb} />{$_("CHOOSE_ROBOT")}
					</Button>

					<div class="flex items-center gap-4 text-[13px] font-semibold text-muted-foreground">
						<span class="h-px flex-1 bg-line"></span>{$_("OR_SELECT")}<span class="h-px flex-1 bg-line"></span>
					</div>

					<div class="grid grid-cols-2 gap-4">
						{#each boardOptions as option (option.id)}
							<button class="board" onclick={() => selectBoard(option.id)}>
								<img src={option.icon} alt="" class="h-9 w-6 object-contain" />
								<span class="font-semibold">{option.name}</span>
							</button>
						{/each}
					</div>
				</div>
			</div>
		</div>
	{/if}
</div>

<style>
	.badge {
		position: absolute;
		top: 12px;
		right: 12px;
		display: inline-flex;
		align-items: center;
		gap: 6px;
		padding: 4px 12px;
		border-radius: 9999px;
		border: 1px solid var(--line);
		background: var(--raised);
		font-size: 13px;
		font-weight: 600;
	}
	/* A pressable choice with the same edge and shadow as an outline button. */
	.board {
		display: flex;
		align-items: center;
		gap: 12px;
		min-height: 56px;
		padding: 0 16px;
		border-radius: 16px;
		border: 1px solid var(--key-edge);
		background: var(--raised);
		box-shadow: 0 var(--key-depth) 0 0 var(--key-edge);
		cursor: pointer;
		transition:
			transform 150ms ease-out,
			box-shadow 150ms ease-out,
			border-color 150ms ease-out,
			background-color 150ms ease-out;
	}
	.board:hover {
		border-color: var(--primary);
		background: var(--surface);
		transform: translateY(calc(var(--key-lift) * -1));
		box-shadow: 0 calc(var(--key-depth) + var(--key-lift)) 0 0 var(--dominant-press);
	}
	.board:active {
		border-color: var(--primary);
		transform: translateY(var(--key-depth));
		box-shadow: none;
	}
	.board:focus-visible {
		outline: 3px solid var(--ring);
		outline-offset: 3px;
	}
</style>
