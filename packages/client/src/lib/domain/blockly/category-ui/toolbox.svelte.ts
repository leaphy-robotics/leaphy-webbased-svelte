import type { ISelectableToolboxItem } from "blockly";
import * as Blockly from "blockly";
import { mount } from "svelte";
import ToolboxComponent from "$components/workspace/blocks/Toolbox.svelte";

export default class LeaphyToolbox extends Blockly.Toolbox {
	component: ReturnType<typeof mount>;
	element: HTMLDivElement;
	props = $state<{
		toolboxDef: Blockly.utils.toolbox.ToolboxItemInfo[];
		workspace: Blockly.Workspace;
		selected: string;
	}>({ toolboxDef: undefined, workspace: undefined, selected: null });

	init() {
		super.init();
		// Blockly makes its focus element a tab stop. People tab through the category
		// buttons instead, so an empty, invisible stop would only be in the way.
		this.getFocusableElement().tabIndex = -1;
	}

	getRestoredFocusableNode() {
		return this;
	}

	/**
	 * Blockly clears the selection when the toolbox itself gets focus. Our categories are
	 * ordinary buttons that are tabbed through, so tabbing in shouldn't close the flyout.
	 */
	onTreeFocus() {}

	/**
	 * Blockly closes an auto-closing flyout when focus leaves the toolbox. Focus also leaves
	 * it when you click a category button or the search field, which would close the flyout
	 * the moment it opens. It still closes after a block is dragged out and on a click on
	 * the workspace (see `syncFlyoutMode` in blockly.ts).
	 */
	onTreeBlur() {}

	/** Opens a category from the keyboard (pointer presses are handled by Blockly itself). */
	activate(id: string) {
		const item = this.getToolboxItemById(id);
		if (!item?.isSelectable()) return;

		// Like a click: the open category closes again
		this.setSelectedItem(item);
	}

	renderContents_(toolboxDef: Blockly.utils.toolbox.ToolboxItemInfo[]) {
		const fragment = document.createDocumentFragment();
		for (let i = 0; i < toolboxDef.length; i++) {
			const toolboxItemDef = toolboxDef[i];
			(this as any).createToolboxItem(toolboxItemDef, fragment);
		}

		this.props.toolboxDef = toolboxDef;
		this.props.workspace = this.workspace_;
		if (!this.component) {
			this.component = mount(ToolboxComponent, {
				target: this.contentsDiv_,
				props: this.props,
			});
		}
	}

	selectItem_(
		oldItem: ISelectableToolboxItem,
		newItem: ISelectableToolboxItem,
	) {
		super.selectItem_(oldItem, newItem);
		this.props.selected = newItem.getId();
		document.body.classList.toggle(
			"toolbox-search",
			newItem.getId() === "l_search",
		);
	}

	deselectItem_(item: ISelectableToolboxItem) {
		super.deselectItem_(item);
		this.props.selected = null;
		document.body.classList.remove("toolbox-search");
	}

	dispose() {
		document.body.classList.remove("toolbox-search");
		super.dispose();
	}
}

Blockly.Css.register(`
	.blocklyToolbox {
		background-color: transparent !important;
		padding: 0 !important;
	}

	.blocklyToolboxCategoryGroup {
		height: 100%;
	}
`);
