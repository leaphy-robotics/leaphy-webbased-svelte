/**
 * Hooks for the tests and for trying things out in the console during
 * development. Never loaded in a production build.
 */
import * as Blockly from "blockly";
import BlocklyState from "$state/blockly.svelte";
import HelpRobot from "$state/helprobot.svelte";
import LastUpload from "$state/lastUpload.svelte";
import { parseCircuit, serializeCircuit } from "./circuit";
import { cleanText } from "./cleanText";
import { availableBlocks, buildContext } from "./context";
import { allowedTypes } from "./pseudocode/catalog";
import { loadBlocks, loadHeadless, parsePseudocode } from "./pseudocode/parse";
import { serializeWorkspace } from "./pseudocode/serialize";
import { runTool } from "./tools";

const hooks = {
	/** The student's program as pseudocode */
	program: () => serializeWorkspace(BlocklyState.workspace),
	context: () => buildContext(),
	parse: (code: string, restrict = true) =>
		parsePseudocode(
			code,
			restrict ? { allowed: allowedTypes(availableBlocks()) } : {},
		),
	/** Writes the program out, reads it back in off screen and writes it out again */
	roundTrip() {
		const before = serializeWorkspace(BlocklyState.workspace);
		const parsed = parsePseudocode(before);
		if (parsed.ok === false) return { before, errors: parsed.errors };
		const workspace = loadHeadless(parsed.state);
		const after = serializeWorkspace(workspace);
		workspace.dispose();
		return { before, after, same: before === after };
	},
	/** Every available block, written out with nothing filled in and read back */
	catalogRoundTrip() {
		const failures: string[] = [];
		const types = [...allowedTypes(availableBlocks())];
		for (const type of types) {
			const workspace = new Blockly.Workspace();
			Blockly.Events.disable();
			try {
				workspace.newBlock(type);
				const before = serializeWorkspace(workspace);
				const parsed = parsePseudocode(before);
				if (parsed.ok === false) {
					failures.push(`${type}: ${parsed.errors.join("; ")}`);
					continue;
				}
				const copy = loadHeadless(parsed.state);
				const after = serializeWorkspace(copy);
				copy.dispose();
				if (before !== after) failures.push(`${type}: ${before} != ${after}`);
			} catch (error) {
				failures.push(`${type}: ${error}`);
			} finally {
				workspace.dispose();
				Blockly.Events.enable();
			}
		}
		return { count: types.length, failures };
	},
	/** Replaces the student's program with one written in pseudocode */
	loadProgram(code: string) {
		const parsed = parsePseudocode(code);
		if (parsed.ok === false) throw new Error(parsed.errors.join("\n"));
		// Only the blocks change: the extensions and other project settings stay
		BlocklyState.workspace.clear();
		loadBlocks(parsed.state, BlocklyState.workspace);
		return serializeWorkspace(BlocklyState.workspace);
	},
	/** The conversation as the model sees it, with every tool call and its result */
	transcript: () => HelpRobot.transcript(),
	circuitRoundTrip(circuit: string) {
		return serializeCircuit(parseCircuit(circuit));
	},
	runTool,
	/** Pretends an upload failed, without a robot */
	uploadFailed: (state: string, error: string) =>
		LastUpload.failed(state, error),
	/** What the student would read of a text with code in it */
	cleanText,
};

export type HelpRobotDebug = typeof hooks;

(window as unknown as { __helprobot: HelpRobotDebug }).__helprobot = hooks;
