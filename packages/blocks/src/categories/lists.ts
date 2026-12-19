import { Msg, Variables, type WorkspaceSvg } from "blockly/core";
import type { ISerializer } from "blockly/core/interfaces/i_serializer";
import { string } from "blockly/core/utils";
import type {
	FlyoutDefinition,
	FlyoutItemInfoArray,
} from "blockly/core/utils/toolbox";
import type { DynamicListManager } from "../extensions";

export class List {
	public type = "Number";

	constructor(
		public id: string,
		public name: string,
	) {}
}

class ListManager implements DynamicListManager {
	public lists: Record<string, List> = {};

	createItem(name: string, id: string = crypto.randomUUID()) {
		this.lists[id] = new List(id, name);
	}

	renameItem(id: string, name: string) {
		this.lists[id].name = name;
	}

	deleteItem(id: string) {
		delete this.lists[id];
		return true;
	}

	getItem(id: string): List | undefined {
		return this.lists[id];
	}

	getItems() {
		return Object.values(this.lists);
	}

	clear() {
		this.lists = {};
	}
}

export const listManager = new ListManager();

interface SerialList {
	name: string;
	id: string;
}
export class ListSerializer implements ISerializer {
	public priority = 90;

	clear() {
		listManager.clear();
	}

	load(state: SerialList[]) {
		for (const listState of state) {
			listManager.createItem(listState.name, listState.id);
		}
	}

	save(): SerialList[] | null {
		const listStates = [];
		for (const list of listManager.getItems()) {
			listStates.push({
				id: list.id,
				name: list.name,
			});
		}

		return listStates.length > 0 ? listStates : null;
	}
}

const INDEX_PREFILL = {
	INDEX: {
		shadow: {
			type: "math_number",
			fields: {
				NUM: 0,
			},
		},
	},
};

/** The blocks that appear once a list has been made with the button */
export const LIST_BLOCKS: FlyoutItemInfoArray = [
	{ kind: "block", type: "lists_add" },
	{ kind: "block", type: "lists_delete", inputs: INDEX_PREFILL },
	{ kind: "sep", gap: 8 },
	{ kind: "block", type: "lists_insert", inputs: INDEX_PREFILL },
	{ kind: "sep", gap: 8 },
	{ kind: "block", type: "lists_replace", inputs: INDEX_PREFILL },
	{ kind: "block", type: "lists_get", inputs: INDEX_PREFILL },
	{ kind: "sep", gap: 8 },
	{ kind: "block", type: "lists_length" },
];

export default function (workspace: WorkspaceSvg) {
	let blockList: FlyoutDefinition = [
		{
			kind: "button",
			text: "%{BKY_LISTS_CREATE}",
			callbackkey: "create_list",
		},
	];

	if (listManager.getItems().length > 0)
		blockList = blockList.concat(LIST_BLOCKS);

	workspace.registerButtonCallback("create_list", () => {
		Variables.promptName(Msg.NEW_LIST, "", (name) => {
			if (!name) return;

			listManager.createItem(name);
			workspace.refreshToolboxSelection();
		});
	});

	return blockList;
}
