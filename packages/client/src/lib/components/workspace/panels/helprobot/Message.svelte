<script lang="ts">
/** One message in the chat: the student's on the right, the help robot's on the left with what it shows. */
import {
	faRotateRight,
	faTriangleExclamation,
} from "@fortawesome/free-solid-svg-icons";
import type { TurnErrorCode } from "@leaphy-robotics/help-server/protocol";
import { _ } from "svelte-i18n";
import { layout } from "$domain/helprobot/layout";
import type { Entry } from "$domain/helprobot/types";
import { Button } from "$lib/components/ui/button/index.js";
import { Icon } from "$lib/components/ui/icon/index.js";
import HelpRobot from "$state/helprobot.svelte";
import AnimationCard from "./AnimationCard.svelte";
import BlocksSnippet from "./BlocksSnippet.svelte";
import Celebration from "./Celebration.svelte";
import ExtensionCard from "./ExtensionCard.svelte";
import RichText from "./RichText.svelte";
import WiringDiagram from "./WiringDiagram.svelte";

interface Props {
	entry: Entry;
	/** Whether this is the answer that is coming in right now */
	live: boolean;
	/** Shown inside a guide step: the guide cheers for finished steps itself */
	guide?: boolean;
}
const { entry, live, guide = false }: Props = $props();

/** The message in reading order: each thing shown sits where the text put it */
const segments = $derived(layout(entry.parts, live));

const ERRORS: Record<TurnErrorCode, string> = {
	rate_limited: "HELPROBOT_ERROR_RATE_LIMITED",
	bad_request: "HELPROBOT_ERROR_BAD_REQUEST",
	unavailable: "HELPROBOT_ERROR_UNAVAILABLE",
};
</script>

{#if entry.from === "student"}
	<div class="flex flex-col items-end gap-2 pl-8" data-testid="helprobot-student">
		{#each entry.parts as part}
			{#if part.kind === "text"}
				<div class="max-w-full rounded-2xl rounded-br-md bg-primary px-3.5 py-2.5 text-primary-foreground [overflow-wrap:anywhere]">{part.text}</div>
			{:else if part.kind === "blocks"}
				<BlocksSnippet state={part.state} />
			{/if}
		{/each}
	</div>
{:else}
	<!-- In a guide a message is a page of the lesson: plain text with the pictures in it. In the chat it is speech bubbles. -->
	<div class="flex min-w-0 flex-col {guide ? 'gap-3' : 'gap-2 pr-4'}" data-testid="helprobot-robot" aria-busy={live}>
		{#each segments as part}
			{#if part.kind === "text"}
				<div class={guide ? "" : "rounded-2xl rounded-bl-md bg-surface px-3.5 py-2.5"}><RichText text={part.text} /></div>
			{:else if part.kind === "blocks"}
				<BlocksSnippet state={part.state} locate />
			{:else if part.kind === "wiring"}
				<WiringDiagram circuit={part.circuit} />
			{:else if part.kind === "animation"}
				<AnimationCard id={part.id} steps={part.steps} />
			{:else if part.kind === "extension"}
				<ExtensionCard id={part.id} />
			{:else if part.kind === "celebration" && !guide}
				<Celebration step={part.step} final={part.final} />
			{/if}
		{/each}

		{#if live && HelpRobot.status === "thinking"}
			<div class="flex items-center gap-1.5 self-start rounded-2xl rounded-bl-md bg-surface px-3.5 py-3" role="status" aria-label={$_("HELPROBOT_THINKING")}>
				<span class="dot"></span><span class="dot"></span><span class="dot"></span>
			</div>
		{/if}

		{#if entry.error}
			<div class="flex flex-col items-start gap-2 rounded-xl border border-warning/50 bg-warning-surface p-3" role="alert">
				<p class="m-0 flex gap-2 text-[14px]">
					<Icon icon={faTriangleExclamation} class="mt-0.5 size-4 shrink-0 text-warning" />
					<span>{$_(ERRORS[entry.error])}</span>
				</p>
				<Button variant="outline" size="sm" onclick={() => HelpRobot.retry()}>
					<Icon icon={faRotateRight} />{$_("HELPROBOT_RETRY")}
				</Button>
			</div>
		{/if}
	</div>
{/if}

<style>
	.dot {
		width: 6px;
		height: 6px;
		border-radius: 50%;
		background: var(--muted-ink);
		animation: wait 1.2s ease-in-out infinite;
	}

	.dot:nth-child(2) {
		animation-delay: 0.15s;
	}

	.dot:nth-child(3) {
		animation-delay: 0.3s;
	}

	@keyframes wait {
		0%,
		60%,
		100% {
			opacity: 0.3;
		}
		30% {
			opacity: 1;
		}
	}

	@media (prefers-reduced-motion: reduce) {
		.dot {
			animation: none;
			opacity: 0.6;
		}
	}
</style>
