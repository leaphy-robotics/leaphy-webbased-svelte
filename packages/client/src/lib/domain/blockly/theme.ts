import { Theme } from "blockly";

/**
 * The typeface on blocks and flyout labels: Lexend, like the rest of the app (DESIGN.md
 * section 3, same fallbacks as --font-sans). Blockly sizes blocks by measuring this text.
 */
export const fontStyle = {
	family: '"Lexend", ui-rounded, "Segoe UI", "Helvetica Neue", sans-serif',
	weight: "600",
	size: 11.5,
};

/** The same font as a CSS font shorthand, for `document.fonts`. */
export const blockFont = `${fontStyle.weight} ${fontStyle.size}pt "Lexend"`;

const [blockStyles, categoryStyles] = [
	{
		leaphy_blocks: { colourPrimary: "#06778f", hat: "cap" },
		mesh_blocks: { colourPrimary: "#009999" },
		loop_blocks: { colourPrimary: "#D9B53F" },
		math_blocks: { colourPrimary: "#75B342" },
		text_blocks: { colourPrimary: "#75B342" },
		logic_blocks: { colourPrimary: "#75B342" },
		variable_blocks: { colourPrimary: "#DE7C3B" },
		list_blocks: { colourPrimary: "#a500cf" },
		procedure_blocks: { colourPrimary: "#4095CE" },
		ble_blocks: { colourPrimary: "#0082fc" },
		ml_blocks: { colourPrimary: "#2e8b57" },
		teachable_blocks: { colourPrimary: "#1d6c37" },
	},

	{
		leaphy_category: { colour: "#06778f" },
		mesh_category: { colour: "#009999" },
		situation_category: { colour: "#D9B53F" },
		numbers_category: { colour: "#75B342" },
		variables_category: { colour: "#DE7C3B" },
		lists_category: { colour: "#a500cf" },
		functions_category: { colour: "#4095CE" },
		ble_category: { colour: "#0082fc" },
		ml_category: { colour: "#2e8b57" },
		teachable_category: { colour: "#1d6c37" },
	},
];

export const dark = Theme.defineTheme("leaphy-dark", {
	name: "leaphy-dark",
	blockStyles,
	categoryStyles,
	fontStyle,
	componentStyles: {
		// A shade deeper than the dark page, so the category strip still stands apart
		toolboxBackgroundColour: "#0e1b21",
		toolboxForegroundColour: "#fff",
		flyoutBackgroundColour: "#203843",
		flyoutForegroundColour: "#f3ede1",
		scrollbarColour: "#4b6170",
		flyoutOpacity: 1,
	},
});

export const light = Theme.defineTheme("leaphy-light", {
	blockStyles,
	categoryStyles,
	fontStyle,
	componentStyles: {
		// The brand ink (DESIGN.md --ink): sits with the teal header, white labels stay crisp
		toolboxBackgroundColour: "#1f3642",
		toolboxForegroundColour: "#fff",
		flyoutBackgroundColour: "#ffffff",
		flyoutForegroundColour: "#1f3642",
		insertionMarkerColour: "#1f3642",
		scrollbarColour: "#c9c6bd",
		flyoutOpacity: 1,
	},
	name: "light",
});
