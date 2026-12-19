import { ContextMenuRegistry } from "blockly";
import { get } from "svelte/store";
import { _ } from "svelte-i18n";
import ExplainState from "$state/explain.svelte";

export const helpRobotExplainOption: ContextMenuRegistry.RegistryItem = {
	id: "helprobot_explain",
	scopeType: ContextMenuRegistry.ScopeType.BLOCK,
	displayText: () => get(_)("HELPROBOT_EXPLAIN"),
	weight: -1,
	preconditionFn() {
		return "enabled";
	},
	// The explanation popup opens next to the block, like the wand does
	callback(scope) {
		ExplainState.open(scope.block);
	},
};
