/**
 * Outlines of real Blockly blocks, as the app's renderer (zelos) draws them.
 * Copied from a workspace rendered for the purpose, so the blocks in the
 * animations have the same notches and corners as the ones students drag.
 * They are drawn at Blockly's own size: a plain block is 196 wide and 48 high.
 */

// The notch that lets blocks click together, drawn left to right and right to left.
const NOTCH =
	"c 2,0 3,1 4,2 l 4,4 c 1,1 2,2 4,2 h 12 c 2,0 3,-1 4,-2 l 4,-4 c 1,-1 2,-2 4,-2";
const NOTCH_BACK =
	"c -2,0 -3,1 -4,2 l -4,4 c -1,1 -2,2 -4,2 h -12 c -2,0 -3,-1 -4,-2 l -4,-4 c -1,-1 -2,-2 -4,-2";

const START = `m 0,0 m 0,4 a 4 4 0 0,1 4,-4 h 8 ${NOTCH}`;
const END = `${NOTCH_BACK} h -8 a 4 4 0 0,1 -4,-4 z`;
/** The mouth of a C-shaped block: in under the header, down `height`, and back out. */
const mouth = (height: number) =>
	`H 64 ${NOTCH_BACK} h -8 a 4 4 0 0,0 -4,4 v ${height - 8} a 4 4 0 0,0 4,4 h 8 ${NOTCH} H 292 a 4 4 0 0,1 4,4`;
const HEADER = `${START} h 244 a 4 4 0 0,1 4,4 v 8 V 40 V 44 a 4 4 0 0,1 -4,4`;

export const shapes = {
	/** A plain block that stacks */
	stack: `${START} h 144 a 4 4 0 0,1 4,4 v 8 V 40 V 44 V 44 a 4 4 0 0,1 -4,4 h -144 ${END}`,
	/** A loop holding two blocks */
	loop: `${HEADER} ${mouth(96)} V 152 V 172 a 4 4 0 0,1 -4,4 h -244 ${END}`,
	/** An if holding one block */
	if: `${HEADER} ${mouth(48)} V 104 V 124 a 4 4 0 0,1 -4,4 h -244 ${END}`,
	/** An if/else holding one block in each part */
	ifElse: `${HEADER} ${mouth(48)} V 100 V 124 a 4 4 0 0,1 -4,4 ${mouth(48)} V 184 V 204 a 4 4 0 0,1 -4,4 h -244 ${END}`,
	/** A block with room for a value on its right */
	use: `${START} h 96 a 4 4 0 0,1 4,4 v 8 V 44 V 44 a 4 4 0 0,1 -4,4 h -96 ${END}`,
	/** A value: a number or a variable */
	value:
		"m 20,0 h 24 a 20 20 0 0,1 20,20 v 0 a 20 20 0 0,1 -20,20 V 40 h -24 a 20 20 0 0,1 -20,-20 v 0 a 20 20 0 0,1 20,-20 z",
};
