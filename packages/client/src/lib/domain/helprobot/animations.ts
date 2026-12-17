/**
 * The "How this works" animations the help robot can play. They are the ones
 * the editor already has, looked up by the block they explain.
 */
import * as Blockly from "blockly";
import { get } from "svelte/store";
import { _ } from "svelte-i18n";
import {
	type Explainer,
	explainerOf,
	explainers,
	isConcept,
} from "$domain/blockly/explainers";
import BlocklyState from "$state/blockly.svelte";

/** Builds a block off screen, just long enough to ask something about it. */
function withScratchBlock<T>(
	type: string,
	read: (block: Blockly.Block) => T,
): T | undefined {
	if (!Blockly.Blocks[type]) return undefined;
	const workspace = new Blockly.Workspace();
	Blockly.Events.disable();
	try {
		return read(workspace.newBlock(type));
	} catch {
		return undefined;
	} finally {
		workspace.dispose();
		Blockly.Events.enable();
	}
}

/**
 * The animation for a block type. When the student has that block in their
 * program theirs is used, so the animation shows their variable and their settings.
 */
export function findAnimation(id: string): Explainer | undefined {
	if (!(id in explainers)) return undefined;
	const own = BlocklyState.workspace?.getBlocksByType(id, false)[0];
	if (own) {
		const explainer = explainerOf(own);
		if (explainer) return explainer;
	}
	return withScratchBlock(id, (block) => explainerOf(block));
}

/** Ideas like loops and waiting are simple enough to explain in words first. */
export const startsCollapsed = (id: string) => isConcept(id);

export function listAnimations(available: Set<string>) {
	const translate = get(_);
	return Object.keys(explainers)
		.filter((id) => available.has(id))
		.map((id) => {
			const explainer = withScratchBlock(id, (block) => explainerOf(block));
			return explainer
				? {
						id,
						title: translate(explainer.title),
						// What each part shows, so the help robot's own steps match the animation
						parts: explainer.steps.map((key) => translate(key)),
						folded: isConcept(id),
					}
				: undefined;
		})
		.filter(Boolean);
}
