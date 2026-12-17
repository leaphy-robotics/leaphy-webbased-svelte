import type { BlockSvg } from "blockly";

/** Which block the "How this works" animation popup is showing, if any. */
class HowItWorksState {
	block = $state<BlockSvg>();
	visible = $state(false);

	show(block: BlockSvg) {
		this.block = block;
		this.visible = true;
	}

	close() {
		this.visible = false;
	}
}

export default new HowItWorksState();
