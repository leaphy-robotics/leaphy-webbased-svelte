<script lang="ts">
/**
 * A guided project. It takes the panel over: the robot walks a path with one
 * stop per step, the task for this step stays pinned on top, and under it is
 * what the help robot prepared for the step (wiring, blocks with gaps, an
 * animation) and whatever was said about it since. One button moves on.
 */
import {
	faCheck,
	faComments,
	faLightbulb,
	faMagnifyingGlass,
	faPencil,
	faXmark,
} from "@fortawesome/free-solid-svg-icons";
import { _ } from "svelte-i18n";
import { Button } from "$lib/components/ui/button/index.js";
import { Icon } from "$lib/components/ui/icon/index.js";
import HelpRobot from "$state/helprobot.svelte";
import Message from "./Message.svelte";
import StarlingAvatar from "./StarlingAvatar.svelte";

interface Props {
	/** The mood of the robot on the path */
	mood: "idle" | "thinking" | "talking" | "celebrating";
}
const { mood }: Props = $props();

const plan = $derived(HelpRobot.plan);
const current = $derived(HelpRobot.currentStep);
const total = $derived(plan?.steps.length ?? 0);
const done = $derived(plan?.steps.filter((step) => step.done).length ?? 0);

/** A finished step the student went back to read, by clicking its stop on the path */
let reviewing = $state<number>();
// Moving on always brings the student back to their own step
$effect(() => {
	current?.index;
	reviewing = undefined;
});

const shown = $derived(
	reviewing ?? current?.index ?? (HelpRobot.finished ? undefined : 0),
);
const step = $derived(shown === undefined ? undefined : plan?.steps[shown]);
const isCurrent = $derived(shown !== undefined && shown === current?.index);
const entries = $derived(
	HelpRobot.entries.filter((entry) => entry.step === shown),
);
/** The step's own content has arrived: the buttons that move on can show */
const ready = $derived(
	!HelpRobot.busy &&
		entries.some((entry) => entry.from === "robot" && !entry.error),
);

/** How far along the path the robot stands: 0 at the first stop, 1 at the last */
const fraction = $derived(
	total > 1 ? Math.min(done, total - 1) / (total - 1) : 0,
);
</script>

{#if plan}
	<div class="relative flex min-h-full flex-col gap-4" data-testid="helprobot-guide">
		<header class="flex flex-col gap-2">
			<p class="m-0 truncate text-sm font-semibold text-muted-foreground" data-testid="helprobot-plan">{plan.title}</p>

			<!-- The path: one stop per step, and the robot standing where the student is -->
			<div class="path relative h-14" role="progressbar" aria-valuemin={0} aria-valuemax={total} aria-valuenow={done} aria-label={$_("HELPROBOT_PLAN_PROGRESS", { values: { done, total } })}>
				<div class="absolute right-[18px] bottom-[10px] left-[18px] h-1 rounded-full bg-surface-strong">
					<div class="h-full origin-left rounded-full bg-success transition-transform duration-300 ease-out" style:transform={`scaleX(${fraction})`}></div>
				</div>
				<ol class="absolute right-[6px] bottom-0 left-[6px] m-0 flex list-none justify-between p-0">
					{#each plan.steps as item, index}
						{@const here = index === current?.index}
						<li>
							<button
								type="button"
								class="stop grid size-6 place-items-center rounded-full border-2 text-[12px] font-bold tabular-nums outline-none transition-colors duration-150 focus-visible:ring-4 focus-visible:ring-ring/30 {item.done ? 'cursor-pointer border-success bg-success text-white' : here ? 'border-dominant bg-raised text-dominant' : 'border-line bg-raised text-muted-foreground'}"
								disabled={!item.done && !here}
								aria-label={`${index + 1}. ${item.title}`}
								aria-current={here ? "step" : undefined}
								title={item.title}
								onclick={() => (reviewing = here ? undefined : index)}
							>
								{#if item.done}<Icon icon={faCheck} class="size-2.5" />{:else}{index + 1}{/if}
							</button>
						</li>
					{/each}
				</ol>
				<div class="walker pointer-events-none absolute bottom-[22px] left-0" style:transform={`translateX(calc(${fraction} * (100cqw - 36px)))`}>
					<StarlingAvatar {mood} size={36} />
				</div>
			</div>
		</header>

		{#if HelpRobot.finished && reviewing === undefined}
			<!-- The end of the guide -->
			<section class="flex flex-1 flex-col items-center justify-center gap-3 py-6 text-center" data-testid="helprobot-finished">
				<StarlingAvatar mood="celebrating" size={96} />
				<h3 class="m-0 text-lead">{$_("HELPROBOT_PROJECT_DONE")}</h3>
				<p class="m-0 max-w-[32ch] text-muted-foreground">{$_("HELPROBOT_PROJECT_DONE_TEXT")}</p>
				{#each HelpRobot.entries.filter((entry) => entry.step === total - 1).slice(-1) as entry (entry.id)}
					{#if entry.from === "robot" && entry.parts.some((part) => part.kind === "text")}
						<div class="w-full text-left"><Message {entry} live={HelpRobot.busy} guide /></div>
					{/if}
				{/each}
				<Button class="mt-2" onclick={() => HelpRobot.abandon()}>
					<Icon icon={faComments} />{$_("HELPROBOT_GUIDE_LEAVE")}
				</Button>
			</section>
		{:else if step && shown !== undefined}
			{#key shown}
				<section class="step flex flex-col gap-4" aria-labelledby="helprobot-step-title">
					<div>
						<p class="m-0 text-sm font-semibold {isCurrent ? 'text-success' : 'text-muted-foreground'}">
							{$_("HELPROBOT_STEP_OF", { values: { step: shown + 1, total } })}
						</p>
						<h3 id="helprobot-step-title" class="m-0 text-lead text-balance">{step.title}</h3>
					</div>

					<!-- The task stays in view while the student reads on and builds -->
					<div class="sticky -top-4 z-10 -mt-4 bg-raised pt-4 pb-2 -mb-2">
					<div class="flex gap-3 rounded-xl border border-line bg-raised p-3" data-testid="helprobot-task">
						<span class="grid size-8 shrink-0 place-items-center rounded-lg text-white {step.done ? 'bg-success' : 'bg-primary'}">
							<Icon icon={step.done ? faCheck : faPencil} class="size-3.5" />
						</span>
						<div class="min-w-0">
							<p class="m-0 text-sm font-semibold text-muted-foreground">{$_(step.done ? "HELPROBOT_TASK_DONE" : "HELPROBOT_TASK")}</p>
							<p class="m-0 font-semibold">{step.task}</p>
						</div>
					</div>
					</div>

					<div class="flex flex-col gap-4">
						{#each entries as entry, index (entry.id)}
							<Message {entry} live={HelpRobot.busy && entry === HelpRobot.entries.at(-1)} guide />
						{:else}
							<!-- The step is being prepared -->
							<div class="flex flex-col gap-2" aria-busy="true" aria-label={$_("HELPROBOT_THINKING")}>
								<div class="h-4 w-11/12 animate-pulse rounded bg-surface-strong"></div>
								<div class="h-4 w-8/12 animate-pulse rounded bg-surface-strong"></div>
								<div class="h-24 animate-pulse rounded-xl bg-surface"></div>
							</div>
						{/each}
					</div>

					{#if isCurrent && ready && HelpRobot.suggestions.length}
						<div class="flex flex-wrap gap-2" role="group" aria-label={$_("HELPROBOT_SUGGESTIONS")}>
							{#each HelpRobot.suggestions as suggestion}
								<Button variant="outline" size="sm" class="h-auto min-h-9 max-w-full whitespace-normal py-1.5 text-left leading-snug" onclick={() => HelpRobot.ask(suggestion)} data-testid="helprobot-suggestion">{suggestion}</Button>
							{/each}
						</div>
					{/if}

					{#if isCurrent && ready}
						<div class="flex flex-col gap-2">
							{#if step.check === "blocks"}
								<Button size="lg" class="w-full" onclick={() => HelpRobot.checkStep()} data-testid="helprobot-check">
									<Icon icon={faMagnifyingGlass} />{$_("HELPROBOT_CHECK_BLOCKS")}
								</Button>
							{:else}
								<Button size="lg" class="w-full" onclick={() => HelpRobot.confirmStep()} data-testid="helprobot-did-this">
									<Icon icon={faCheck} />{$_("HELPROBOT_DID_THIS")}
								</Button>
							{/if}
							<Button variant="outline" class="w-full" onclick={() => HelpRobot.hint()} data-testid="helprobot-hint">
								<Icon icon={faLightbulb} />{$_("HELPROBOT_HINT")}
							</Button>
						</div>
					{:else if !isCurrent}
						<Button variant="outline" class="self-start" onclick={() => (reviewing = undefined)}>
							{$_("HELPROBOT_BACK_TO_STEP")}
						</Button>
					{/if}
				</section>
			{/key}
		{/if}

		{#if HelpRobot.celebrating}
			<!-- A short cheer over the finished step, then on to the next -->
			<div class="cheer absolute inset-0 z-20 flex flex-col items-center justify-center gap-2 bg-raised/95 text-center" role="status">
				<StarlingAvatar mood="celebrating" size={80} />
				<p class="m-0 text-lead">{$_(HelpRobot.finished ? "HELPROBOT_PROJECT_DONE" : "HELPROBOT_STEP_DONE")}</p>
				{#if !HelpRobot.finished}<p class="m-0 text-muted-foreground">{$_("HELPROBOT_NEXT_STEP")}</p>{/if}
			</div>
		{/if}

		<footer class="mt-auto flex flex-wrap justify-between gap-2 pt-2">
			<Button variant="ghost" size="sm" onclick={() => (HelpRobot.showChat = true)}>
				<Icon icon={faComments} />{$_("HELPROBOT_SHOW_CHAT")}
			</Button>
			{#if !HelpRobot.finished}
				<Button variant="ghost" size="sm" onclick={() => HelpRobot.abandon()} data-testid="helprobot-stop-guide">
					<Icon icon={faXmark} />{$_("HELPROBOT_GUIDE_STOP")}
				</Button>
			{/if}
		</footer>
	</div>
{/if}

<style>
	.path {
		container-type: inline-size;
	}

	.walker {
		transition: transform 300ms ease-out;
	}

	.step {
		animation: rise 200ms ease-out;
	}

	.cheer {
		animation: appear 150ms ease-out;
	}

	@keyframes rise {
		from {
			opacity: 0;
			transform: translateY(8px);
		}
	}

	@keyframes appear {
		from {
			opacity: 0;
		}
	}

	@media (prefers-reduced-motion: reduce) {
		.walker {
			transition: none;
		}

		.step,
		.cheer {
			animation: none;
		}
	}
</style>
