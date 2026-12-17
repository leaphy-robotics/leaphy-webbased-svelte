<script lang="ts">
/**
 * The popup next to a block that explains it: the help robot says what the
 * block does in the student's program. A follow-up question carries on in the
 * help robot panel, where there is room for a whole conversation.
 */
import { computePosition, flip, shift, size } from "@floating-ui/dom";
import { faArrowUp, faXmark } from "@fortawesome/free-solid-svg-icons";
import { onDestroy, onMount } from "svelte";
import { _ } from "svelte-i18n";
import IconButton from "$components/app/IconButton.svelte";
import HelpRobotPanel from "$components/workspace/panels/HelpRobot.svelte";
import Message from "$components/workspace/panels/helprobot/Message.svelte";
import StarlingAvatar from "$components/workspace/panels/helprobot/StarlingAvatar.svelte";
import { Button } from "$lib/components/ui/button/index.js";
import { Icon } from "$lib/components/ui/icon/index.js";
import ExplainState from "$state/explain.svelte";
import HelpRobot from "$state/helprobot.svelte";
import WorkspaceState from "$state/workspace.svelte";

// The popup is remounted per block ({#key}), so reading these once is right.
// svelte-ignore state_referenced_locally
const block = ExplainState.block;

let position = $state<{ x: number; y: number }>();
let element = $state<HTMLDivElement>();
let question = $state("");
/** The conversation moved to the panel: closing the popup must not stop it */
let handedOver = false;

/** What was said since the popup opened, without the question the app asked for the student */
const entries = $derived(
	HelpRobot.explainFrom === undefined
		? []
		: HelpRobot.entries.slice(HelpRobot.explainFrom + 1),
);
const mood = $derived(HelpRobot.status === "idle" ? "idle" : HelpRobot.status);

function click(event: MouseEvent) {
	// composedPath: the clicked button may be gone from the page by now.
	const path = event.composedPath();
	// An enlarged wiring diagram is part of the popup, though it sits on top of the page.
	const inDialog = path.some((target) => target instanceof HTMLDialogElement);
	if (!inDialog && element && !path.includes(element)) ExplainState.close();
}

function keydown(event: KeyboardEvent) {
	// An enlarged picture closes first, by itself.
	if (
		event.key === "Escape" &&
		!event.defaultPrevented &&
		!document.querySelector("dialog[open]")
	)
		ExplainState.close();
}

/** Carry on in the help robot panel, where it is available. */
function handOver() {
	if (!HelpRobot.available) return false;
	handedOver = true;
	HelpRobot.open();
	ExplainState.close();
	return true;
}

function followUp(text: string) {
	const asked = text.trim();
	if (!asked || HelpRobot.busy) return;
	question = "";
	handOver();
	HelpRobot.ask(asked);
}

async function place() {
	if (!element) return;
	// The block may have been deleted, or never drawn.
	const reference = block?.getSvgRoot()?.querySelector(".blocklyPath");
	if (!reference) {
		ExplainState.close();
		return;
	}

	// Beside the block, on whichever side has room (below it when neither
	// does), and clear of the header.
	const padding = { top: 76, right: 16, bottom: 16, left: 16 };
	position = await computePosition(reference, element, {
		placement: "right-start",
		strategy: "fixed",
		middleware: [
			flip({
				padding: 16,
				fallbackPlacements: ["left-start", "bottom-start", "top-start"],
			}),
			shift({ padding }),
			size({
				padding,
				apply({ availableWidth, availableHeight, elements }) {
					Object.assign(elements.floating.style, {
						maxWidth: `${Math.max(0, availableWidth)}px`,
						maxHeight: `${Math.max(0, availableHeight)}px`,
					});
				},
			}),
		],
	});
}

// The popup grows as the answer comes in.
$effect(() => {
	if (!element) return;
	const observer = new ResizeObserver(place);
	observer.observe(element);
	return () => observer.disconnect();
});

// The popup has no room for a guide, so a project moves to the panel.
$effect(() => {
	if (HelpRobot.guiding && HelpRobot.explainFrom !== undefined) handOver();
});

onMount(() => {
	if (!block) return;

	// With the panel open the explanation joins the conversation already there.
	if (WorkspaceState.SidePanel === HelpRobotPanel) {
		handedOver = true;
		HelpRobot.explain(block, ExplainState.watched);
		ExplainState.close();
		return;
	}
	HelpRobot.explain(block, ExplainState.watched, false);
});

// Keeps the block lit, so it is clear which one this is about.
$effect(() => {
	const root = block?.getSvgRoot();
	root?.classList.add("block-spotlight");
	return () => root?.classList.remove("block-spotlight");
});

onDestroy(() => {
	if (!handedOver) HelpRobot.stop();
	HelpRobot.explainFrom = undefined;
});
</script>

<svelte:body onclick={click} />
<svelte:window onkeydown={keydown} />
<div
	bind:this={element}
	role="dialog"
	aria-labelledby="explanation-title"
	data-testid="explain-popup"
	data-sentry-block
	class="fixed flex w-[420px] flex-col overflow-hidden rounded-3xl border border-line bg-raised text-[15px] text-foreground shadow-modal"
	style:top={`${position?.y ?? 0}px`}
	style:left={`${position?.x ?? 0}px`}
	style:visibility={position ? "visible" : "hidden"}
>
	<div class="flex h-13 shrink-0 items-center gap-3 border-b border-line pr-2 pl-4">
		<StarlingAvatar {mood} size={32} />
		<h2 id="explanation-title" class="m-0 flex-1 truncate text-[16px]">{$_("EXPLANATION")}</h2>
		<IconButton icon={faXmark} label={$_("CLOSE")} side="left" onclick={() => ExplainState.close()} />
	</div>

	<div class="flex min-h-0 flex-col gap-4 overflow-y-auto p-4" aria-live="polite">
		{#each entries as entry, index (entry.id)}
			<Message {entry} live={HelpRobot.busy && index === entries.length - 1} />
		{:else}
			<!-- The explanation is on its way -->
			<div class="flex flex-col gap-2" aria-busy="true" aria-label={$_("HELPROBOT_THINKING")}>
				<div class="h-4 w-11/12 animate-pulse rounded bg-surface-strong"></div>
				<div class="h-4 w-9/12 animate-pulse rounded bg-surface-strong"></div>
				<div class="h-4 w-7/12 animate-pulse rounded bg-surface-strong"></div>
			</div>
		{/each}

		{#if HelpRobot.suggestions.length && !HelpRobot.busy}
			<div class="flex flex-wrap gap-2" role="group" aria-label={$_("HELPROBOT_SUGGESTIONS")}>
				{#each HelpRobot.suggestions as suggestion}
					<Button variant="outline" size="sm" class="h-auto min-h-9 max-w-full whitespace-normal py-1.5 text-left leading-snug" onclick={() => followUp(suggestion)}>{suggestion}</Button>
				{/each}
			</div>
		{/if}
	</div>

	<form class="shrink-0 border-t border-line p-3" onsubmit={(event) => { event.preventDefault(); followUp(question); }}>
		<div class="flex items-center gap-2 rounded-full border border-input bg-raised py-1 pr-1 pl-4 transition-shadow duration-150 focus-within:border-ring focus-within:ring-4 focus-within:ring-ring/30">
			<label class="sr-only" for="explain-question">{$_("HELPROBOT_FOLLOW_UP")}</label>
			<input id="explain-question" bind:value={question} maxlength="2000" autocomplete="off" placeholder={$_("HELPROBOT_FOLLOW_UP")} class="h-9 min-w-0 flex-1 bg-transparent text-[15px] outline-none placeholder:text-muted-foreground" />
			<Button type="submit" size="icon-sm" aria-label={$_("HELPROBOT_SEND")} title={$_("HELPROBOT_SEND")} disabled={!question.trim() || HelpRobot.busy}><Icon icon={faArrowUp} /></Button>
		</div>
	</form>
</div>
