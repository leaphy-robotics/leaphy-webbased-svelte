/**
 * Puts what the help robot shows where it belongs in what it writes. The model
 * marks the spot for each picture, animation or snippet with [[show]] in its
 * text, in the order it asks for them, so a message reads like a page of lesson
 * material: a sentence, the thing it is about, the next sentence.
 */
import { cleanText } from "./cleanText";
import type { Part } from "./types";

/** [[show]], and the variations a model comes up with, like [[show_wiring]] */
export const MARKER = /\[\[\s*show[^\]\n]{0,24}\]\]/gi;
/** The start of a marker that is still being written */
const UNFINISHED = /\[\[?[^\]\n]{0,6}\]?$/;

type Visual = Exclude<Part, { kind: "text" }>;

export function layout(parts: Part[], live: boolean): Part[] {
	const visuals = parts.filter((part): part is Visual => part.kind !== "text");
	const placed = new Set<Visual>();
	const result: Part[] = [];
	let next = 0;

	const pushText = (text: string) => {
		const trimmed = text.replace(/^\s+|\s+$/g, "");
		if (trimmed) result.push({ kind: "text", text: trimmed });
	};

	parts.forEach((part, index) => {
		if (part.kind !== "text") {
			// Something the text has no spot for goes where it came in
			if (!placed.has(part)) {
				placed.add(part);
				result.push(part);
			}
			return;
		}

		const growing = live && index === parts.length - 1;
		let { text } = cleanText(part.text, growing);
		if (growing) text = text.replace(UNFINISHED, "");

		const pieces = text.split(MARKER);
		pieces.forEach((piece, position) => {
			pushText(piece);
			if (position === pieces.length - 1) return;
			// The spot is for the next thing that hasn't been placed yet. While the
			// answer is still coming in it may not be there: the spot stays empty.
			while (next < visuals.length && placed.has(visuals[next])) next++;
			const visual = visuals[next];
			if (visual) {
				placed.add(visual);
				result.push(visual);
				next++;
			}
		});
	});
	return result;
}
