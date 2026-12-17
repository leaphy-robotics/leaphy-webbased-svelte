/**
 * Carries out what the help robot asks to show. Each tool checks its input
 * against the real editor first: blocks must exist and fit, wiring comes from
 * the app's own generators, an extension must run on this board. What fails the
 * check never reaches the student; the model gets the reason and tries again.
 */
import type {
	HelpContext,
	Plan,
	ToolCall,
} from "@leaphy-robotics/help-server/protocol";
import { arduino } from "@leaphy-robotics/leaphy-blocks";
import BlocklyState from "$state/blockly.svelte";
import { findAnimation } from "./animations";
import {
	circuitForBlocks,
	currentCircuit,
	hasWiring,
	parseCircuit,
	serializeCircuit,
} from "./circuit";
import { plainText } from "./cleanText";
import { availableBlocks } from "./context";
import { allowedTypes } from "./pseudocode/catalog";
import { loadHeadless, parsePseudocode } from "./pseudocode/parse";
import type { Part } from "./types";

export interface ToolOutcome {
	/** What the model is told */
	result: string;
	/** What the student gets to see, if the check passed */
	part?: Part;
	/** Whether the model should get another turn to react to the result */
	followUp: boolean;
	/** Another turn only when nothing else was shown with it: a guide step needs more than an animation */
	followUpIfAlone?: boolean;
}

/** The parts of the conversation a tool can change. */
export interface ToolHost {
	context: HelpContext;
	plan: Plan | undefined;
	setPlan(plan: Plan | undefined): void;
	setSuggestions(replies: string[]): void;
}

/** A snippet with more blocks than this needs a gap for the student to fill */
const MAX_SNIPPET_BLOCKS = 6;

const shown = (part?: Part, followUp = false): ToolOutcome => ({
	result: "Shown to the student.",
	part,
	followUp,
});
const failed = (reason: string): ToolOutcome => ({
	result: `ERROR, nothing was shown: ${reason}`,
	followUp: true,
});

const text = (value: unknown) =>
	typeof value === "string" ? value.trim() : "";

/** The editor's generator is shared, so put it back the way the editor needs it. */
function restoreGenerator() {
	try {
		if (BlocklyState.workspace) arduino.workspaceToCode(BlocklyState.workspace);
	} catch {
		// The editor regenerates on its next change anyway
	}
}

function parse(code: string) {
	return parsePseudocode(code, { allowed: allowedTypes(availableBlocks()) });
}

function showBlocks(args: ToolCall["args"]): ToolOutcome {
	const code = text(args.code);
	if (!code) return failed("code is empty.");

	const parsed = parse(code);
	if (parsed.ok === false)
		return failed(
			`${parsed.errors.join("\n")}\nFix the pseudocode and call show_blocks again. Don't mention this to the student.`,
		);
	// The help robot coaches: a snippet is a few blocks, never a finished program
	if (parsed.types.includes("leaphy_start"))
		return failed(
			"this includes the start block, which makes it a whole program. Show only the few blocks this moment is about, without the start block, and leave a gap (___) for the student's part. Don't mention this to the student.",
		);
	if (parsed.blocks > MAX_SNIPPET_BLOCKS && !parsed.gaps)
		return failed(
			`this is ${parsed.blocks} blocks with no gap, which hands the student the answer. Show at most ${MAX_SNIPPET_BLOCKS} blocks, or leave a gap (___) for the part the student should work out. Don't mention this to the student.`,
		);
	return shown({ kind: "blocks", state: parsed.state });
}

function showWiring(args: ToolCall["args"]): ToolOutcome {
	const code = text(args.code);
	const drawn = text(args.circuit);
	let circuit: string;

	if (drawn) {
		// Written out part by part: it only has to be something the app can draw
		try {
			circuit = serializeCircuit(parseCircuit(drawn));
		} catch (error) {
			return failed(
				`${error instanceof Error ? error.message : error}. Fix the circuit and call show_wiring again. Don't mention this to the student.`,
			);
		}
	} else if (code) {
		const parsed = parse(code);
		if (parsed.ok === false)
			return failed(
				`${parsed.errors.join("\n")}\nFix the pseudocode and call show_wiring again.`,
			);
		const workspace = loadHeadless(parsed.state);
		try {
			circuit = circuitForBlocks(workspace, restoreGenerator);
		} finally {
			workspace.dispose();
		}
	} else {
		circuit = currentCircuit(BlocklyState.workspace);
	}

	if (!hasWiring(circuit))
		return failed(
			drawn
				? "the circuit has no cable lines."
				: code
					? "these blocks didn't give a wiring diagram. Call show_wiring again with circuit instead: write the part and its cable yourself (see the list of parts that can be drawn). Don't mention this to the student."
					: "the student's program uses no parts that need wiring yet.",
		);
	return {
		result: `Shown to the student, at its [[show]] spot in your text. The diagram shows:\n${circuit}`,
		part: { kind: "wiring", circuit },
		followUp: false,
	};
}

function showAnimation(args: ToolCall["args"], host: ToolHost): ToolOutcome {
	const id = text(args.id);
	const steps = Array.isArray(args.steps)
		? args.steps.map((step) => plainText(text(step))).filter(Boolean)
		: [];
	if (
		!host.context.animations.some((animation) => animation.id === id) ||
		!findAnimation(id)
	)
		return failed(
			`there is no animation "${id}". Choose an id from the list of animations, or explain in words.`,
		);
	if (steps.length !== 3)
		return failed("steps must be exactly three sentences.");
	// In a guide the animation comes on top of what the task needs, so the model goes on
	if (host.plan)
		return {
			result:
				"Shown to the student. If this step's task needs wiring or blocks and you haven't shown them yet in this step, show them now (blocks with a gap).",
			part: { kind: "animation", id, steps },
			followUp: false,
			followUpIfAlone: true,
		};
	return shown({ kind: "animation", id, steps });
}

function suggestExtension(args: ToolCall["args"], host: ToolHost): ToolOutcome {
	const id = text(args.id);
	const extension = host.context.extensions.find((e) => e.id === id);
	if (!extension)
		return failed(
			`there is no extension "${id}". Use an id from the list of extensions.`,
		);
	if (extension.state === "enabled")
		return failed(
			`the student already added ${extension.name}. Its blocks are in the list of available blocks.`,
		);
	if (extension.state === "needs_board")
		return {
			result: `Shown to the student. ${extension.name} only runs on the ${extension.needsBoard ?? "Arduino Nano ESP32"} board, and the card asks the student which board is in their robot. The same robot can hold either board, so say that it depends on the board inside (its name is printed on it). Never say their robot can't do it.`,
			part: { kind: "extension", id },
			followUp: false,
		};
	return shown({ kind: "extension", id });
}

function suggestReplies(args: ToolCall["args"], host: ToolHost): ToolOutcome {
	const replies = Array.isArray(args.replies)
		? args.replies
				.map((reply) => plainText(text(reply)))
				.filter(Boolean)
				.slice(0, 3)
		: [];
	host.setSuggestions(replies);
	return shown();
}

function setPlan(args: ToolCall["args"], host: ToolHost): ToolOutcome {
	const steps = (Array.isArray(args.steps) ? args.steps : [])
		.map((step) => ({
			title: plainText(text(step?.title)),
			task: plainText(text(step?.task) || text(step?.title)),
			check: step?.check === "self" ? ("self" as const) : ("blocks" as const),
			done: false,
		}))
		.filter((step) => step.title)
		.slice(0, 8);

	const done = host.plan?.steps.filter((step) => step.done) ?? [];
	if (!steps.length) {
		host.setPlan(undefined);
		return { result: "The guided project is stopped.", followUp: false };
	}

	const title = text(args.title) || host.plan?.title || "";
	if (!title) return failed("title is empty.");
	host.setPlan({ title, steps: [...done, ...steps] });
	return {
		result: `The guide is on screen. Current step: ${done.length + 1}. ${steps[0].title}. Task: ${steps[0].task} (check: ${steps[0].check}). Now write what the student needs for this step only, and show it: wiring for a part to plug in, blocks with a gap, and the animation when a sensor or idea is new.`,
		followUp: true,
	};
}

function completeStep(host: ToolHost): ToolOutcome {
	const plan = host.plan;
	const current = plan?.steps.findIndex((step) => !step.done) ?? -1;
	if (!plan || current === -1)
		return failed("there is no guided project step to complete.");

	const steps = plan.steps.map((step, index) =>
		index === current ? { ...step, done: true } : step,
	);
	host.setPlan({ ...plan, steps });

	const next = steps[current + 1];
	return {
		result: next
			? `Step ${current + 1} is done and the student saw a celebration. Now write what they need for step ${current + 2}: ${next.title}. Task: ${next.task} (check: ${next.check}). Show it: wiring for a part to plug in, blocks with a gap, and the animation when a sensor or idea is new.`
			: "That was the last step: the project is finished and the student saw a celebration. Tell them to upload the program and watch their robot do the work.",
		part: {
			kind: "celebration",
			step: plan.steps[current].title,
			final: !next,
		},
		followUp: true,
	};
}

export function runTool(call: ToolCall, host: ToolHost): ToolOutcome {
	try {
		switch (call.name) {
			case "show_blocks":
				return showBlocks(call.args);
			case "show_wiring":
				return showWiring(call.args);
			case "show_animation":
				return showAnimation(call.args, host);
			case "suggest_extension":
				return suggestExtension(call.args, host);
			case "suggest_replies":
				return suggestReplies(call.args, host);
			case "set_plan":
				return setPlan(call.args, host);
			case "complete_step":
				return completeStep(host);
			default:
				return failed(`there is no tool called ${call.name}.`);
		}
	} catch (error) {
		return failed(error instanceof Error ? error.message : String(error));
	}
}
