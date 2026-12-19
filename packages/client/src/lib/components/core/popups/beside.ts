import { computePosition, flip, shift, size } from "@floating-ui/dom";
import type { BlockSvg } from "blockly";

/** The 60px header plus a 16px gap */
const padding = { top: 76, right: 16, bottom: 16, left: 16 };

/**
 * Where a popup about a block goes: beside it, on whichever side has room
 * (below it when neither does). Undefined when the block is no longer drawn.
 */
export async function beside(
	block: BlockSvg | undefined,
	popup: HTMLElement,
): Promise<{ x: number; y: number } | undefined> {
	const anchor = block?.getSvgRoot()?.querySelector(".blocklyPath");
	if (!anchor) return undefined;

	return computePosition(anchor, popup, {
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
