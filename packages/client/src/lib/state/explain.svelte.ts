import type { BlockSvg } from "blockly";

/** Which block the explanation popup is open for: picked with the wand, or by right-click. */
class ExplainState {
	block = $state<BlockSvg>();
	/** The student came from the block's "How this works" animation, so the help robot builds on it */
	watched = false;

	open(block: BlockSvg, watched = false) {
		this.watched = watched;
		this.block = block;
	}

	close() {
		this.block = undefined;
	}
}

export default new ExplainState();
