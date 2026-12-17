<script lang="ts">
/**
 * The help robot: an AI teacher in a side panel next to the blocks. It sees the
 * student's robot and program, and coaches instead of handing over the answer.
 */
import {
	faArrowLeft,
	faArrowUp,
	faGraduationCap,
	faRotateLeft,
	faStop,
	faXmark,
} from "@fortawesome/free-solid-svg-icons";
import { onMount, tick } from "svelte";
import { _ } from "svelte-i18n";
import IconButton from "$components/app/IconButton.svelte";
import { Button } from "$lib/components/ui/button/index.js";
import { Icon } from "$lib/components/ui/icon/index.js";
import HelpRobot from "$state/helprobot.svelte";
import WorkspaceState from "$state/workspace.svelte";
import Self from "./HelpRobot.svelte";
import Guide from "./helprobot/Guide.svelte";
import Message from "./helprobot/Message.svelte";
import StarlingAvatar from "./helprobot/StarlingAvatar.svelte";

let question = $state("");
let scroller = $state<HTMLDivElement>();
let input = $state<HTMLTextAreaElement>();
/** Follow the answer as it grows, unless the student scrolled up to read */
let following = true;

let celebrating = $state(false);
const mood = $derived(
	celebrating
		? "celebrating"
		: HelpRobot.status === "idle"
			? "idle"
			: HelpRobot.status,
);

// svelte-ignore state_referenced_locally
let celebrated = HelpRobot.celebrations;
$effect(() => {
	if (HelpRobot.celebrations === celebrated) return;
	celebrated = HelpRobot.celebrations;
	celebrating = true;
	const timer = setTimeout(() => (celebrating = false), 1400);
	return () => clearTimeout(timer);
});

function onscroll() {
	if (!scroller) return;
	following =
		scroller.scrollHeight - scroller.scrollTop - scroller.clientHeight < 48;
}

/** The guide has the panel, unless the student asked to see the whole chat */
const guiding = $derived(HelpRobot.guiding && !HelpRobot.showChat);

// Whatever changes in the chat, keep the newest part in view
$effect(() => {
	for (const entry of HelpRobot.entries)
		for (const part of entry.parts) if (part.kind === "text") part.text.length;
	HelpRobot.status;
	HelpRobot.suggestions.length;
	// A guide step is read from the top, so it doesn't run away while it is written
	if (!following || guiding) return;
	tick().then(() => scroller?.scrollTo({ top: scroller.scrollHeight }));
});

// A new step, or switching between guide and chat, starts at the top
$effect(() => {
	HelpRobot.currentStep?.index;
	const toChat = !guiding;
	tick().then(() =>
		scroller?.scrollTo({ top: toChat ? scroller.scrollHeight : 0 }),
	);
});

// In a guide, a question and its answer are at the bottom of the step
let asked = 0;
$effect(() => {
	const questions = HelpRobot.entries.filter(
		(entry) => entry.from === "student",
	).length;
	if (questions > asked && guiding)
		tick().then(() =>
			scroller?.scrollTo({ top: scroller.scrollHeight, behavior: "smooth" }),
		);
	asked = questions;
});

function send(text = question) {
	if (!text.trim() || HelpRobot.busy) return;
	if (text === question) question = "";
	following = true;
	HelpRobot.ask(text);
	input?.focus();
}

function onkeydown(event: KeyboardEvent) {
	if (event.key !== "Enter" || event.shiftKey || event.isComposing) return;
	event.preventDefault();
	send();
}

onMount(() => {
	HelpRobot.prepare();
	input?.focus();
});
</script>

<div class="flex h-full min-w-0 flex-col text-[15px] text-foreground" data-testid="helprobot-panel" data-sentry-block>
	<header class="flex h-13 shrink-0 items-center gap-2 border-b border-line pr-2 pl-3">
		<!-- Room above the robot, so its hop isn't cut off -->
		<span class="grid size-10 shrink-0 place-items-center">
			<!-- In a guide the robot is out walking the path -->
			{#if guiding}<Icon icon={faGraduationCap} class="size-5 text-dominant" />{:else}<StarlingAvatar {mood} size={36} />{/if}
		</span>
		<h2 class="m-0 min-w-0 flex-1 truncate text-[16px]">{$_("HELPROBOT_TITLE")}</h2>
		<IconButton icon={faRotateLeft} label={$_("HELPROBOT_NEW_CHAT")} side="left" disabled={HelpRobot.entries.length < 2} onclick={() => HelpRobot.restart()} />
		<IconButton icon={faXmark} label={$_("CLOSE")} side="left" onclick={() => WorkspaceState.toggleSidePanel(Self)} />
	</header>

	{#if HelpRobot.guiding && HelpRobot.showChat}
		<div class="flex shrink-0 border-b border-line bg-surface px-4 py-2">
			<Button variant="outline" size="sm" onclick={() => (HelpRobot.showChat = false)} data-testid="helprobot-back-to-guide">
				<Icon icon={faArrowLeft} />{$_("HELPROBOT_BACK_TO_STEP")}
			</Button>
		</div>
	{/if}

	<div bind:this={scroller} {onscroll} class="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-4" role="log" aria-label={$_("HELPROBOT_MESSAGES")} aria-live="polite">
		{#if guiding}
			<Guide {mood} />
		{:else}
			<div class="flex flex-col gap-4">
				{#if HelpRobot.entries.length === 1}
					<!-- A fresh chat: the starling says hello in person -->
					<div class="flex justify-center pt-4 pb-2"><StarlingAvatar mood="idle" size={88} /></div>
				{/if}
				{#each HelpRobot.entries as entry, index (entry.id)}
					<Message {entry} live={HelpRobot.busy && index === HelpRobot.entries.length - 1} />
				{/each}
			</div>
		{/if}

		{#if HelpRobot.suggestions.length && !HelpRobot.busy && !guiding}
			<div class="mt-4 flex flex-wrap gap-2" role="group" aria-label={$_("HELPROBOT_SUGGESTIONS")}>
				{#each HelpRobot.suggestions as suggestion}
					<Button variant="outline" size="sm" class="h-auto min-h-9 max-w-full whitespace-normal py-1.5 text-left leading-snug" onclick={() => send(suggestion)} data-testid="helprobot-suggestion">{suggestion}</Button>
				{/each}
			</div>
		{/if}
	</div>

	<form class="shrink-0 border-t border-line px-4 pt-3 pb-2" onsubmit={(event) => { event.preventDefault(); send(); }}>
		<div class="flex items-end gap-2 rounded-[22px] border border-input bg-raised py-1 pr-1 pl-4 transition-shadow duration-150 focus-within:border-ring focus-within:ring-4 focus-within:ring-ring/30">
			<label class="sr-only" for="helprobot-question">{$_("HELPROBOT_PLACEHOLDER")}</label>
			<textarea
				id="helprobot-question"
				bind:this={input}
				bind:value={question}
				{onkeydown}
				rows="1"
				maxlength="2000"
				placeholder={$_(guiding ? "HELPROBOT_PLACEHOLDER_STEP" : "HELPROBOT_PLACEHOLDER")}
				class="field-sizing-content max-h-32 min-h-9 min-w-0 flex-1 resize-none bg-transparent py-2 text-[15px] leading-snug outline-none placeholder:text-muted-foreground"
			></textarea>
			{#if HelpRobot.busy}
				<Button type="button" variant="outline" size="icon-sm" aria-label={$_("HELPROBOT_STOP")} title={$_("HELPROBOT_STOP")} onclick={() => HelpRobot.stop()}><Icon icon={faStop} /></Button>
			{:else}
				<Button type="submit" size="icon-sm" aria-label={$_("HELPROBOT_SEND")} title={$_("HELPROBOT_SEND")} disabled={!question.trim()}><Icon icon={faArrowUp} /></Button>
			{/if}
		</div>
		<p class="m-0 mt-2 text-center text-[12px] leading-snug text-muted-foreground">{$_("HELPROBOT_AI_NOTICE")}</p>
	</form>
</div>
