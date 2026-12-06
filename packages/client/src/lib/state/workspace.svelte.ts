import { serialization } from "blockly";
import type * as monaco from "monaco-editor";
import { type Component, untrack } from "svelte";
import defaultCPP from "$assets/default-program.ino?raw";
import defaultPython from "$assets/default-program.py?raw";
import ErrorPopup from "$components/core/popups/popups/Error.svelte";
import Advanced from "$components/workspace/advanced/Advanced.svelte";
import Blocks from "$components/workspace/blocks/Blocks.svelte";
import ML from "$components/workspace/ml/ML.svelte";
import Python from "$components/workspace/python/Python.svelte";
import { loadWorkspaceFromString } from "$domain/blockly/blockly";
import { FileHandle, type Handle } from "$domain/handles";
import { type RobotDevice, robots } from "$domain/robots";
import { RobotType } from "$domain/robots.types";
import { projectDB } from "$domain/storage";
import { findAsync, track } from "$state/utils";
import type MicroPythonIO from "../micropython";
import type { IOEventTarget } from "../micropython";
import BlocklyState from "./blockly.svelte";
import PopupState from "./popup.svelte";

export const Mode = {
	BLOCKS: Blocks as Component,
	ADVANCED: Advanced as Component,
	PYTHON: Python as Component,
	ML: ML as Component,
};

export function getModeID(mode: Component) {
	switch (mode) {
		case Mode.ML:
		case Mode.BLOCKS: {
			return "BLOCKS";
		}
		case Mode.ADVANCED: {
			return "ADVANCED";
		}
		case Mode.PYTHON: {
			return "PYTHON";
		}
	}
}

const extensionMap = {
	l_flitz_nano: RobotType.L_FLITZ_NANO,
	l_starling: RobotType.L_STARLING,
	l_starling_nano: RobotType.L_STARLING,
	l_starling_nano_esp32: RobotType.L_STARLING,
	l_original: RobotType.L_ORIGINAL,
	l_original_uno: RobotType.L_ORIGINAL,
	l_original_nano: RobotType.L_ORIGINAL,
	l_original_nano_esp32: RobotType.L_ORIGINAL,
	l_nano: RobotType.L_NANO,
	l_nano_esp32: RobotType.L_NANO,
	l_uno: RobotType.L_UNO,
	l_mega: RobotType.L_MEGA,
	l_micropython: RobotType.L_MICROPYTHON,
};

type ModeID = NonNullable<ReturnType<typeof getModeID>>;

/** The program a fresh project starts with in the code editors. */
const defaultCode: Partial<Record<ModeID, string>> = {
	ADVANCED: defaultCPP,
	PYTHON: defaultPython,
};

function normalizeCode(code: string | undefined) {
	return (code ?? "").replaceAll("\r\n", "\n").trim();
}

/** Owns UI-only state: current mode, side panel, code buffer, and code editor instance. */
class WorkspaceUIState {
	code = $state("");
	codeEditor = $state<monaco.editor.IStandaloneCodeEditor>();
	/**
	 * Whether the project is the same as when it was loaded or last saved.
	 * Derived by comparing the content with a baseline; call markSaved() to
	 * move the baseline to what is on screen now.
	 */
	saveState = $state(true);

	/** Per editor: the content as it was when loaded or last saved */
	private baseline: Partial<Record<ModeID, string>> = {};
	/** Whether the blocks matched their baseline the last time we looked */
	private blocksClean = true;
	private lastMode: ModeID | undefined;

	SidePanel = $state<Component | undefined>();
	Mode = $state<Component>(Mode.BLOCKS);

	constructor() {
		$effect.root(() => {
			$effect(() => {
				track(this.Mode);

				PopupState.clear();
				this.SidePanel = undefined;
			});

			// Code editors: unsaved when the code differs from the baseline
			$effect(() => {
				const code = this.code ?? "";
				const mode = this.mode;

				untrack(() => {
					const entered = mode !== this.lastMode;
					this.lastMode = mode;

					if (mode === "BLOCKS") {
						this.saveState = this.blocksClean;
						return;
					}

					// Switching editors starts from what the other editor produced,
					// so there is nothing typed here to lose yet
					if (entered || this.baseline[mode] === undefined) {
						this.baseline[mode] = code;
					}
					this.saveState = code === this.baseline[mode];
				});
			});

			// Blocks: unsaved when the workspace differs from the baseline
			$effect(() => {
				const workspace = BlocklyState.workspace;
				if (!workspace) return;

				untrack(() => {
					// A workspace that appears while the project counts as saved was
					// just loaded (start screen, restore, open), so it is the baseline
					if (this.blocksClean) {
						const signature = this.blocksSignature();
						if (signature !== undefined) this.baseline.BLOCKS = signature;
					}
					this.checkBlocks();
				});

				const listener = (event: { isUiEvent: boolean }) => {
					// Selecting, scrolling and opening the toolbox change nothing
					if (event.isUiEvent || workspace !== BlocklyState.workspace) return;

					// One edit fires many events (a drag, a paste, loading a project):
					// compare once per frame, not once per event
					if (pending) return;
					pending = requestAnimationFrame(() => {
						pending = 0;
						if (workspace === BlocklyState.workspace) this.checkBlocks();
					});
				};
				let pending = 0;
				workspace.addChangeListener(listener);
				return () => {
					cancelAnimationFrame(pending);
					workspace.removeChangeListener(listener);
				};
			});
		});
	}

	/**
	 * The blocks, their fields and variables, without their position: dragging
	 * a stack somewhere else is not a change worth saving.
	 */
	private blocksSignature() {
		const workspace = BlocklyState.workspace;
		if (!workspace) return undefined;

		try {
			const state = serialization.workspaces.save(workspace);
			for (const block of state.blocks?.blocks ?? []) {
				delete block.x;
				delete block.y;
			}
			return JSON.stringify(state);
		} catch {
			return undefined;
		}
	}

	private checkBlocks() {
		const signature = this.blocksSignature();
		if (signature === undefined) return;

		this.baseline.BLOCKS ??= signature;
		this.blocksClean = signature === this.baseline.BLOCKS;
		if (this.mode === "BLOCKS") this.saveState = this.blocksClean;
	}

	/** The project on screen is now the saved one: loaded, opened, saved or new. */
	markSaved() {
		untrack(() => {
			if (this.mode === "BLOCKS") {
				// Before the workspace is created (start screen, restore) there is
				// nothing to read yet: the baseline is taken when it appears
				const signature = this.blocksSignature();
				if (signature !== undefined) this.baseline.BLOCKS = signature;
				this.blocksClean = true;
			} else {
				this.baseline[this.mode] = this.code ?? "";
			}

			this.saveState = true;
		});
	}

	/** Nothing worth keeping: only the start block, or no code beyond the default program. */
	isEmpty() {
		const mode = this.mode;
		if (mode === "BLOCKS") {
			if (!BlocklyState.workspace) return true;
			return BlocklyState.workspace.getAllBlocks(false).length <= 1;
		}

		const code = normalizeCode(this.code);
		return code === "" || code === normalizeCode(defaultCode[mode]);
	}

	get mode() {
		return getModeID(this.Mode);
	}

	toggleSidePanel(panel: Component) {
		this.SidePanel = this.SidePanel === panel ? undefined : panel;
	}
}

/** Owns persistence: IndexedDB tempSaves, named saves, and block loading. */
class WorkspacePersistenceState {
	handleSave = $state<number>();

	constructor(
		private ui: WorkspaceUIState,
		private robotRef: () => RobotDevice,
	) {}

	async updateFileHandle() {
		await projectDB.saves.update(this.handleSave, {
			mode: this.ui.mode,
			robot: this.robotRef().id,
			date: Date.now(),
		});
	}

	async tempSave() {
		let mode = this.ui.mode;
		let content = this.ui.code;

		if (mode === "BLOCKS") {
			// No workspace exists yet on the start screen, so there is nothing to save
			if (!BlocklyState.workspace) return;

			content = JSON.stringify(
				serialization.workspaces.save(BlocklyState.workspace),
			);
		}

		const existingSave = await projectDB.tempSaves
			.where("mode")
			.equals(mode)
			.and((save) =>
				mode === "BLOCKS" ? save.robot === this.robotRef().id : true,
			)
			.first();

		// An untouched project doesn't belong in the "continue working" list
		if (this.ui.isEmpty()) {
			if (existingSave) await projectDB.tempSaves.delete(existingSave.id);
			return;
		}

		if (existingSave) {
			projectDB.tempSaves.update(existingSave.id, {
				content,
				fileSave: this.handleSave,
				date: Date.now(),
				robot: this.robotRef().id,
			});
		} else {
			projectDB.tempSaves.add({
				mode,
				content,
				fileSave: this.handleSave,
				date: Date.now(),
				robot: this.robotRef().id,
			});
		}
	}

	async loadBlocks(robotId: string) {
		const fetchedSave = await projectDB.tempSaves
			.where("mode")
			.equals("BLOCKS")
			.and((save) => save.robot === robotId)
			.first();

		return fetchedSave?.content || null;
	}
}

/** Owns file system access: FileSystemFileHandle, open, and serialize. */
class WorkspaceFileState {
	handle = $state<Handle | undefined>();

	constructor(
		private ui: WorkspaceUIState,
		private persistence: WorkspacePersistenceState,
		private robotRef: () => RobotDevice,
		private openFn: (name: string, content: string) => boolean,
	) {}

	/** Returns false, without remembering the file, if it isn't a valid project. */
	async openFileHandle(file: FileSystemFileHandle) {
		const content = await (await file.getFile()).text();
		if (!this.openFn(file.name, content)) return false;

		this.handle = new FileHandle(file);

		const existingSaves = await projectDB.saves.toArray();
		const existingSave = await findAsync(existingSaves, (save) =>
			save.fileHandle.isSameEntry(file),
		);

		try {
			if (!existingSave) {
				this.persistence.handleSave = await projectDB.saves.add({
					mode: this.ui.mode,
					robot: this.robotRef().id,
					date: Date.now(),
					fileHandle: file,
				});
			} else {
				this.persistence.handleSave = existingSave.id;
				await this.persistence.updateFileHandle();
			}
		} catch {
			// this will fail in tests because of the fake filesystemfilehandle
		}

		return true;
	}

	serialize() {
		if (this.ui.Mode === Mode.BLOCKS || this.ui.Mode === Mode.ML) {
			return JSON.stringify(
				serialization.workspaces.save(BlocklyState.workspace),
			);
		}

		return this.ui.code;
	}
}

class WorkspaceState {
	uploadLog = $state<string[]>([]);

	robot = $state<RobotDevice>();
	microPythonIO = $state<MicroPythonIO>();
	microPythonRun = $state<IOEventTarget>();

	private _ui = new WorkspaceUIState();
	private _persistence = new WorkspacePersistenceState(
		this._ui,
		() => this.robot,
	);
	private _file = new WorkspaceFileState(
		this._ui,
		this._persistence,
		() => this.robot,
		this.open.bind(this),
	);

	constructor() {
		window.addEventListener("beforeunload", this.tempSave.bind(this));
	}

	// --- UI slice delegates ---
	get code() {
		return this._ui.code;
	}
	set code(v) {
		this._ui.code = v;
	}

	get codeEditor() {
		return this._ui.codeEditor;
	}
	set codeEditor(v) {
		this._ui.codeEditor = v;
	}

	get saveState() {
		return this._ui.saveState;
	}
	/**
	 * Setting this to true means "what is on screen is the saved project": it
	 * becomes the baseline that later changes are compared with.
	 */
	set saveState(v) {
		if (v) this._ui.markSaved();
		else this._ui.saveState = false;
	}

	/** Whether there is nothing worth keeping: only the start block or the default program. */
	isEmpty() {
		return this._ui.isEmpty();
	}

	get SidePanel() {
		return this._ui.SidePanel;
	}
	set SidePanel(v) {
		this._ui.SidePanel = v;
	}

	get Mode() {
		return this._ui.Mode;
	}
	set Mode(v) {
		this._ui.Mode = v;
	}

	get mode() {
		return this._ui.mode;
	}

	toggleSidePanel(panel: Component) {
		this._ui.toggleSidePanel(panel);
	}

	// --- Persistence slice delegates ---
	get handleSave() {
		return this._persistence.handleSave;
	}
	set handleSave(v) {
		this._persistence.handleSave = v;
	}

	async updateFileHandle() {
		return this._persistence.updateFileHandle();
	}

	async tempSave() {
		return this._persistence.tempSave();
	}

	async loadBlocks() {
		return this._persistence.loadBlocks(this.robot.id);
	}

	// --- File slice delegates ---
	get handle() {
		return this._file.handle;
	}
	set handle(v) {
		this._file.handle = v;
		// The code on screen was just read from this file
		if (v) this._ui.markSaved();
	}

	async openFileHandle(file: FileSystemFileHandle) {
		return this._file.openFileHandle(file);
	}

	serialize() {
		return this._file.serialize();
	}

	// --- open() lives on the facade as it touches both UI and robot state ---
	/** Returns false if the content isn't a valid project. */
	open(name: string, content: string) {
		if (name.endsWith(".ino")) {
			this._ui.Mode = Mode.ADVANCED;
			this._ui.code = content;
		} else if (name.endsWith(".py")) {
			this._ui.Mode = Mode.PYTHON;
			this.robot = robots.l_nano_esp32;
			this._ui.code = content;
		} else {
			if (this._ui.Mode === Mode.BLOCKS && BlocklyState.workspace) {
				if (!loadWorkspaceFromString(content, BlocklyState.workspace)) {
					return false;
				}
			} else {
				try {
					BlocklyState.restore = JSON.parse(content);
				} catch {
					PopupState.open({
						component: ErrorPopup,
						data: {
							title: "INVALID_WORKSPACE",
							message: "INVALID_WORKSPACE_MESSAGE",
						},
						allowInteraction: false,
					});
					return false;
				}
				this._ui.Mode = Mode.BLOCKS;
			}

			const extension = name.split(".").at(-1);
			const robot = extensionMap[extension];
			if (!robot) {
				PopupState.open({
					component: ErrorPopup,
					data: {
						title: "UNDEFINED_ROBOT",
						message: "UNDEFINED_ROBOT_MESSAGE",
					},
					allowInteraction: false,
				});
				this._ui.markSaved();
				return true;
			}

			this.robot = Object.values(robots).find((r) => r.type === robot);
		}

		this._ui.markSaved();
		return true;
	}
}

export default new WorkspaceState();
