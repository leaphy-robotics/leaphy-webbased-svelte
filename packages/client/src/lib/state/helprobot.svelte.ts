/**
 * The help robot conversation. It lives as long as the page does: closing the
 * panel keeps it, reloading or switching robots starts fresh. Nothing is saved,
 * so there is no student profile; the project itself is the memory.
 */
import type {
	ChatMessage,
	Plan,
	ToolCall,
	TurnErrorCode,
} from "@leaphy-robotics/help-server/protocol";
import type { Block, BlockSvg } from "blockly";
import type { Component } from "svelte";
import { get } from "svelte/store";
import { _ } from "svelte-i18n";
import { findExplainer } from "$domain/blockly/explainers";
import { cleanText } from "$domain/helprobot/cleanText";
import { streamTurn, TurnError } from "$domain/helprobot/client";
import {
	buildContext,
	isSupported,
	plainProgram,
} from "$domain/helprobot/context";
import { greeting } from "$domain/helprobot/greeting";
import { APP_NOTE, windowStart } from "$domain/helprobot/history";
import { MARKER } from "$domain/helprobot/layout";
import { parsePseudocode } from "$domain/helprobot/pseudocode/parse";
import { serializeBlock } from "$domain/helprobot/pseudocode/serialize";
import { runTool, type ToolOutcome } from "$domain/helprobot/tools";
import type { Entry, Part } from "$domain/helprobot/types";
import WorkspaceState from "$state/workspace.svelte";

/** How often the model may correct itself or react to a result within one answer */
const MAX_ROUNDS = 4;
/** How long the guide cheers for a finished step before it moves on, in ms */
export const CELEBRATION = 1800;

export type Status = "idle" | "thinking" | "talking";

class HelpRobotState {
	entries = $state<Entry[]>([]);
	suggestions = $state<string[]>([]);
	plan = $state<Plan>();
	status = $state<Status>("idle");
	/** Counts finished steps, so the avatar can celebrate each one */
	celebrations = $state(0);
	/** True for a moment after a step is finished, while the guide cheers */
	celebrating = $state(false);
	/** The student is looking at the whole conversation instead of their guide step */
	showChat = $state(false);

	/** The conversation as the model sees it */
	private history: ChatMessage[] = [];
	/** Messages before this one are no longer sent: the conversation got too long */
	private historyStart = 0;
	private session = crypto.randomUUID();
	private robot = "";
	private previousProgram: string | undefined;
	private abort: AbortController | undefined;
	private nextId = 1;

	/** The panel component, handed over by the workspace screen so this file needn't import it */
	private panel: Component | undefined;

	attach(panel: Component) {
		this.panel = panel;
	}

	/** Whether the help robot can be used right now: Starling or Nano, in block mode */
	get available(): boolean {
		return isSupported(WorkspaceState.robot);
	}

	get busy() {
		return this.status !== "idle";
	}

	/** A guided project is running: the panel shows the guide instead of the chat */
	get guiding() {
		return !!this.plan;
	}

	/** Every step of the guided project is done */
	get finished() {
		return !!this.plan && this.plan.steps.every((step) => step.done);
	}

	/** Which step of the guide something said right now belongs to */
	private get stepTag(): number | undefined {
		if (!this.plan) return undefined;
		return this.currentStep?.index ?? this.plan.steps.length - 1;
	}

	private robotEntry(parts: Part[] = []) {
		this.entries.push({
			id: this.nextId++,
			from: "robot",
			parts,
			step: this.stepTag,
		});
		return this.entries.at(-1);
	}

	private cheer() {
		this.celebrations++;
		this.celebrating = true;
		setTimeout(() => {
			this.celebrating = false;
		}, CELEBRATION);
	}

	get currentStep() {
		const index = this.plan?.steps.findIndex((step) => !step.done) ?? -1;
		return index === -1 ? undefined : { index, ...this.plan.steps[index] };
	}

	open() {
		if (!this.available) return;
		this.prepare();
		if (this.panel) WorkspaceState.SidePanel = this.panel;
	}

	/** Called when the panel appears: says hello, or starts over after a robot switch. */
	prepare() {
		if (this.robot !== WorkspaceState.robot.id) this.reset();
		if (!this.entries.length) this.greet();
	}

	reset() {
		this.abort?.abort();
		this.entries = [];
		this.suggestions = [];
		this.plan = undefined;
		this.celebrating = false;
		this.showChat = false;
		this.explainFrom = undefined;
		this.status = "idle";
		this.history = [];
		this.historyStart = 0;
		this.previousProgram = undefined;
		this.session = crypto.randomUUID();
		this.robot = WorkspaceState.robot?.id ?? "";
	}

	/** Starts a new conversation. The project stays, so the help robot picks up from the blocks. */
	restart() {
		this.reset();
		this.greet();
	}

	private greet() {
		this.robot = WorkspaceState.robot.id;
		const hello = greeting();
		this.entries.push({
			id: this.nextId++,
			from: "robot",
			parts: [{ kind: "text", text: hello.text }],
		});
		this.suggestions = hello.suggestions;
	}

	/** Something the student typed, or a suggestion they picked. */
	async ask(text: string) {
		const question = text.trim();
		if (!question || this.busy) return;
		await this.send(question, [{ kind: "text", text: question }]);
	}

	/** Where in the conversation the explanation popup's own part starts, while it is open */
	explainFrom = $state<number>();

	/**
	 * Explains a block in the student's program: the wand, or right-click and
	 * Explain. In the panel when that is open, otherwise in the small popup next
	 * to the block (`inPanel` false), which reads the conversation from here on.
	 * `watched` means they just saw the block's "How this works" animation.
	 */
	async explain(block: BlockSvg, watched = false, inPanel = true) {
		if (this.busy) return;
		if (inPanel) {
			if (!this.available) return;
			this.open();
		} else {
			if (this.robot !== WorkspaceState.robot.id) this.reset();
			this.robot = WorkspaceState.robot.id;
			this.explainFrom = this.entries.length;
		}

		const translate = get(_);
		const code = serializeBlock(block);
		const explainer = findExplainer(block);
		const title = explainer ? translate(explainer.title) : block.type;

		if (watched) {
			const steps =
				explainer?.steps.map((key) => translate(key)).join(" ") ?? "";
			return this.send(
				`[The student just watched the "How this works" animation "${title}" for a block in their program (marked) and pressed Ask the help robot. The animation already told them: ${steps} Don't repeat that and don't play the animation again. Build on it: connect it to what this block does in their own program, in a few simple sentences. Offer follow-up questions with suggest_replies.]`,
				[
					{
						kind: "text",
						text: translate("HELPROBOT_AFTER_ANIMATION_QUESTION", {
							values: { title },
						}),
					},
				],
				block,
			);
		}

		const parsed = parsePseudocode(code);
		const parts: Part[] = [
			{ kind: "text", text: translate("HELPROBOT_EXPLAIN_QUESTION") },
		];
		if (parsed.ok) parts.push({ kind: "blocks", state: parsed.state });

		await this.send(
			`[The student pressed Explain on a block in their program. Explain in a few simple sentences what it does in their program, as to someone who never coded, using their own values. Ask nothing back. Show at most one thing: its animation if it has one in the list that is not folded, otherwise its wiring if it talks to something plugged in. Three sentences at most besides that. Offer follow-up questions with suggest_replies. The block is marked in the program. It is: ${code.slice(0, 600)}]`,
			parts,
			block,
		);
	}

	/** After a "How this works" animation: build on it instead of repeating it. */
	askAfterAnimation(block: BlockSvg) {
		return this.explain(block, true);
	}

	/** "Check my blocks": the help robot looks at the program for the current step. */
	async checkStep() {
		const step = this.currentStep;
		if (!step || this.busy) return;
		await this.send(
			`[The student pressed "Check my blocks" for step ${step.index + 1}: ${step.title}. Its task: ${step.task} Look at their program now. If it does what the task asks, in any correct way (their own values, pins, names and extra blocks are fine), call complete_step. If it doesn't yet, don't complete it: give one hint about what is missing.]`,
			[{ kind: "text", text: get(_)("HELPROBOT_CHECK_BLOCKS") }],
		);
	}

	/** The student pressed Add on an extension card: carry on with what they wanted to build. */
	async extensionAdded(name: string) {
		if (this.busy) return;
		await this.send(
			`[The student pressed Add on the ${name} extension card. It is added now, and its blocks are in the list of available blocks. Carry on with what they wanted to do with it: start the guide if it is a project, otherwise the next small step. Don't ask whether to continue.]`,
			[
				{
					kind: "text",
					text: get(_)("HELPROBOT_EXTENSION_ADDED_SAY", { values: { name } }),
				},
			],
		);
	}

	/** "Give me a hint": the next, more concrete level of help for this step. */
	async hint() {
		const step = this.currentStep;
		if (!step || this.busy) return;
		await this.send(
			`[The student pressed "Give me a hint" for step ${step.index + 1}: ${step.title}. Its task: ${step.task} Look at their program to see how far they are, and give help that is one level more concrete than your last help in this step. Never the same hint twice.]`,
			[{ kind: "text", text: get(_)("HELPROBOT_HINT") }],
		);
	}

	/** Leaves the guided project. The blocks stay; the conversation goes on as a normal chat. */
	abandon() {
		if (!this.plan) return;
		this.stop();
		this.plan = undefined;
		this.showChat = false;
		this.closeHistory();
		this.history.push(
			{
				role: "user",
				content:
					"[The student pressed Stop on the guided project. It is no longer running. Don't continue it unless they ask.]",
			},
			{ role: "assistant", content: "(ok)" },
		);
	}

	/** "I did this": steps like wiring can't be seen, the student says when they're done. */
	async confirmStep() {
		const step = this.currentStep;
		if (!step || this.busy) return;

		this.entries.push({
			id: this.nextId++,
			from: "student",
			parts: [{ kind: "text", text: get(_)("HELPROBOT_DID_THIS") }],
			step: step.index,
		});
		this.entries.push({
			id: this.nextId++,
			from: "robot",
			parts: [{ kind: "celebration", step: step.title, final: false }],
			step: step.index,
		});

		const steps = this.plan.steps.map((item, index) =>
			index === step.index ? { ...item, done: true } : item,
		);
		this.plan = { ...this.plan, steps };
		const next = steps[step.index + 1];
		const celebration = this.entries.at(-1).parts[0];
		if (celebration.kind === "celebration") celebration.final = !next;
		this.cheer();

		this.closeHistory();
		this.history.push({
			role: "user",
			content: next
				? `[The student pressed "I did this" for step ${step.index + 1}: ${step.title}. It is marked done and they saw a celebration. Now write what they need for step ${step.index + 2}: ${next.title}. Task: ${next.task} (check: ${next.check}). Show it: wiring for a part to plug in, blocks with a gap, and the animation when a sensor or idea is new.]`
				: `[The student pressed "I did this" for the last step: ${step.title}. The project is finished and they saw a celebration. Say in one sentence what their robot does now.]`,
		});
		await this.run(this.robotEntry());
	}

	/** A copy of the conversation as the model sees it, for tests and evaluation. */
	transcript(): ChatMessage[] {
		return structuredClone(this.history);
	}

	/** Stops an answer that is still coming in. */
	stop() {
		this.abort?.abort();
	}

	/** Tries the last question again after a failed answer. */
	async retry() {
		const last = this.entries.at(-1);
		if (this.busy || last?.from !== "robot" || !last.error) return;
		last.error = undefined;
		await this.run(last);
	}

	private async send(content: string, parts: Part[], focus?: Block) {
		this.entries.push({
			id: this.nextId++,
			from: "student",
			parts,
			step: this.stepTag,
		});
		this.closeHistory();
		this.history.push({ role: "user", content });
		this.suggestions = [];

		await this.run(this.robotEntry(), focus);
	}

	/**
	 * Gets the help robot's answer into `entry`. The model can take several
	 * rounds: when a snippet fails its check it gets the reason and tries again,
	 * and after results it needs to see (wiring, a finished step) it carries on.
	 */
	private async run(entry: Entry, focus?: Block) {
		const first = entry;
		this.abort = new AbortController();
		const { signal } = this.abort;
		this.status = "thinking";
		this.suggestions = [];

		const previousProgram = this.previousProgram;
		this.previousProgram = plainProgram();

		try {
			for (let round = 0; round < MAX_ROUNDS; round++) {
				const context = buildContext({
					plan: this.plan,
					previousProgram: round === 0 ? previousProgram : undefined,
					focus,
				});

				let text = "";
				const calls: ToolCall[] = [];
				this.historyStart = windowStart(this.history, this.historyStart);
				const events = streamTurn(
					{
						session: this.session,
						context,
						messages: this.history.slice(this.historyStart),
					},
					signal,
				);
				for await (const event of events) {
					if (event.type === "text") {
						this.status = "talking";
						text += event.delta;
						const last = entry.parts.at(-1);
						if (last?.kind === "text") last.text += event.delta;
						else entry.parts.push({ kind: "text", text: event.delta });
					} else if (event.type === "tool_call") {
						calls.push(event.call);
					}
				}

				// Without any code it typed out: the model repeats what it sees itself do
				const written = cleanText(text);
				this.history.push({
					role: "assistant",
					content: written.text,
					...(calls.length ? { toolCalls: calls } : {}),
				});

				let followUp = false;
				const outcomes: ToolOutcome[] = [];
				for (const call of calls) {
					const outcome = runTool(call, {
						context,
						plan: this.plan,
						setPlan: (plan) => {
							// A new guide takes the panel over
							if (plan && !this.plan) this.showChat = false;
							this.plan = plan;
						},
						setSuggestions: (replies) => {
							this.suggestions = this.withoutButtons(replies);
						},
					});
					this.history.push({
						role: "tool",
						toolCallId: call.id,
						name: call.name,
						content: outcome.result,
					});
					outcomes.push(outcome);
					if (outcome.part) {
						entry.parts.push(outcome.part);
						if (outcome.part.kind === "celebration") this.cheer();
					}
					followUp ||=
						outcome.followUp ||
						(!!outcome.followUpIfAlone &&
							!calls.some(
								(other) =>
									other.name === "show_blocks" || other.name === "show_wiring",
							));
				}
				// A spot in the text with nothing to put there, or blocks typed out as
				// code (which the student doesn't see): the model has to call the tool.
				const spots = text.match(MARKER)?.length ?? 0;
				const shown = outcomes.filter((outcome) => outcome.part).length;
				const missing = Math.max(
					spots - shown,
					written.leaked && !shown ? 1 : 0,
				);
				if (!followUp && missing && round < MAX_ROUNDS - 1) {
					this.history.push({
						role: "user",
						content: `${APP_NOTE} ${
							written.leaked
								? "you typed blocks or a tool call as text. The student can't see that part."
								: `your text has ${spots} [[show]] spot${spots === 1 ? "" : "s"} but only ${shown} thing${shown === 1 ? " was" : "s were"} shown, so the student sees a gap.`
						} Call the show tool for ${missing === 1 ? "the missing one" : `each of the ${missing} missing ones`} now, in order. Write no text.]`,
					});
					followUp = true;
				}

				if (!followUp) break;
				this.status = "thinking";
				// What comes next is about another step: it starts a message of its own there
				if (entry.step !== this.stepTag) entry = this.robotEntry();
			}

			if (!entry.parts.length) {
				// Nothing more to say after a step change is fine; no answer at all is not
				if (entry === first) entry.error = "unavailable";
				else this.entries.splice(this.entries.indexOf(entry), 1);
			}
		} catch (error) {
			if (signal.aborted) {
				// Stopped by the student: keep what was said, and tell the model so
				this.closeHistory();
				if (!entry.parts.length)
					this.entries.splice(this.entries.indexOf(entry), 1);
			} else {
				entry.error = this.errorCode(error);
			}
		} finally {
			this.status = "idle";
		}
	}

	/** In a guide the step has its own buttons: a suggested reply that says the same is noise. */
	private withoutButtons(replies: string[]) {
		if (!this.plan) return replies;
		const translate = get(_);
		const plain = (text: string) =>
			text
				.toLowerCase()
				.replace(/[^\p{L}\p{N}]+/gu, " ")
				.trim();
		const buttons = [
			"HELPROBOT_CHECK_BLOCKS",
			"HELPROBOT_DID_THIS",
			"HELPROBOT_HINT",
		].map((key) => plain(translate(key)));
		return replies.filter(
			(reply) => !buttons.some((button) => plain(reply).includes(button)),
		);
	}

	private errorCode(error: unknown): TurnErrorCode {
		if (!(error instanceof TurnError)) console.error(error);
		return error instanceof TurnError ? error.code : "unavailable";
	}

	/** The API wants every question answered, also one that was stopped or failed. */
	private closeHistory() {
		if (this.history.at(-1)?.role === "user")
			this.history.push({
				role: "assistant",
				content: "(no answer was given)",
			});
	}
}

export default new HelpRobotState();

if (import.meta.env.DEV) import("$domain/helprobot/debug");
