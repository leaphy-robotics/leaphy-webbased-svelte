/**
 * Keeps code out of what the student reads. The model is told to show blocks
 * with a tool, but now and then it types them out (or types the tool call
 * itself). Anything that is clearly one of our blocks or tools written as code
 * is taken out; the caller then asks the model to show it properly.
 */
import { TOOL_NAMES } from "@leaphy-robotics/help-server/protocol";
import * as Blockly from "blockly";
import { getSchema } from "./pseudocode/schema";

const TOOLS = new Set<string>(TOOL_NAMES);
/** Block types and tool names always have an underscore; ordinary words don't */
const NAME = /[a-z][a-z0-9]*(?:_[a-z0-9]+)+/g;

const isOurs = (name: string) => TOOLS.has(name) || name in Blockly.Blocks;

/** The end of the (…) or {…} that opens at `start`. The end of the text when it never closes. */
function closing(text: string, start: number): number {
	const open = text[start];
	const close = open === "(" ? ")" : "}";
	let depth = 0;
	for (let i = start; i < text.length; i++) {
		if (text[i] === '"') {
			const end = text.indexOf('"', i + 1);
			if (end === -1) return text.length;
			i = end;
		} else if (text[i] === open) depth++;
		else if (text[i] === close && --depth === 0) return i + 1;
	}
	return text.length;
}

/** The words printed on a block, without the places where something goes */
function wordsOn(type: string): string {
	const words = getSchema(type)
		?.label.replace(/[[{][^\]}]*[\]}]/g, " ")
		.replace(/\s+/g, " ")
		.trim();
	return words || "";
}

export interface CleanText {
	text: string;
	/** Whether blocks or a tool call were written out as text */
	leaked: boolean;
}

/** `live`: the text is still coming in, so something at the end may be unfinished */
export function cleanText(source: string, live = false): CleanText {
	let leaked = false;

	// The model's own notation for a tool call, when it ends up in the text
	let text = source.replace(/<tool_call>[\s\S]*?(?:<\/tool_call>|$)/g, () => {
		leaked = true;
		return "";
	});

	// Code fences hold nothing a student should read
	text = text.replace(/```[\s\S]*?(?:```|$)/g, () => {
		leaked = true;
		return "";
	});

	// A note about what it meant to show: [animation: leaphy_sonar_read with …]
	text = text.replace(/\[[^[\]\n]*\]/g, (note) => {
		if (!note.match(NAME)?.some(isOurs)) return note;
		leaked = true;
		return "";
	});

	let result = "";
	let from = 0;
	NAME.lastIndex = 0;
	for (let match = NAME.exec(text); match; match = NAME.exec(text)) {
		const name = match[0];
		const start = match.index;
		let end = start + name.length;
		const opener = /^\s*([({])/.exec(text.slice(end));
		// A name that isn't ours is still code when it's called the way blocks are
		const called =
			opener &&
			(isOurs(name) || /^\s*\([A-Z][A-Z0-9_]*=/.test(text.slice(end)));

		if (called) {
			end = closing(text, end + opener[0].length - 1);
			// NAME { … } after a block: the blocks it holds
			for (
				let held = /^\s*[A-Z][A-Z0-9]*\s*\{/.exec(text.slice(end));
				held;
				held = /^\s*[A-Z][A-Z0-9]*\s*\{/.exec(text.slice(end))
			)
				end = closing(text, end + held[0].length - 1);
			leaked = true;
			result += text.slice(from, start).replace(/`$/, "");
			if (text[end] === "`") end++;
		} else if (isOurs(name)) {
			// Only the name of a block: the words on it say the same
			const words = TOOLS.has(name) ? "" : wordsOn(name);
			result += text.slice(from, start).replace(/`$/, "");
			if (text[end] === "`") end++;
			result += words ? `**${words}**` : "";
			// It may already have been bold
			result = result.replace(/\*\*\*\*([^*]+)\*\*$/, "**$1");
		} else {
			continue;
		}
		from = end;
		NAME.lastIndex = end;
	}
	text = result + text.slice(from);

	// Half a block name that is still being written
	if (live) text = text.replace(/`?[a-z][a-z0-9]*_[a-z0-9_]*$/, "");

	return { text: text.replace(/\n{3,}/g, "\n\n"), leaked };
}

/** For short texts that are shown as they are: titles, tasks, suggested replies */
export const plainText = (text: string) =>
	cleanText(text).text.replace(/\s+/g, " ").trim();
