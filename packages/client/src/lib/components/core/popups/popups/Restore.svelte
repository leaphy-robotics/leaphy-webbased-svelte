<script lang="ts">
import { faRotateLeft, faXmark } from "@fortawesome/free-solid-svg-icons";
import { getContext, onDestroy } from "svelte";
import { _, locale } from "svelte-i18n";
import IconButton from "$components/app/IconButton.svelte";
import RobotRestore from "$components/app/RobotRestore.svelte";
import ErrorPopup from "$components/core/popups/popups/Error.svelte";
import { robots } from "$domain/robots";
import { projectDB, type SavedContent, type SavedFile } from "$domain/storage";
import { Button } from "$lib/components/ui/button/index.js";
import { Icon } from "$lib/components/ui/icon/index.js";
import { relativeTime } from "$lib/format";
import AppState, { Screen } from "$state/app.svelte";
import BlocklyState from "$state/blockly.svelte";
import PopupState, {
	type PopupState as PopupStateType,
} from "$state/popup.svelte";
import RobotRestoreState from "$state/robotRestore.svelte";
import SerialState, { Prompt } from "$state/serial.svelte";
import { track } from "$state/utils";
import WorkspaceState, { Mode } from "$state/workspace.svelte";

interface Props {
	saves: ((SavedContent | SavedFile) & { type: string; saveID: number })[];
}
let { saves = $bindable() }: Props = $props();

const popupState = getContext<PopupStateType>("state");
let value = $state<SavedContent | SavedFile | "robot">("robot");
// Once the student picks something, we stop pre-selecting for them
let picked = false;

function pick(option: SavedContent | SavedFile | "robot") {
	picked = true;
	value = option;
}

const saveOptions = $derived(
	saves.map((save) => {
		const robot = robots[save.robot];

		let name = robot.name;
		if (save.mode === "ADVANCED") {
			name = `C++ - ${robot.name}`;
		} else if (save.mode === "PYTHON") {
			name = `MicroPython - ${robot.name}`;
		}

		if ("fileHandle" in save) {
			name = `${save.fileHandle.name} (${name})`;
		}

		return [name, save];
	}) as [string, SavedContent | SavedFile][],
);

function cancel() {
	popupState.close();
}

async function open() {
	if (!value) return;
	if (value === "robot") {
		const program = await RobotRestoreState.getProgram(Prompt.MAYBE);
		if (!program) {
			return PopupState.open({
				component: ErrorPopup,
				data: {
					title: "NO_PROGRAM",
					message: "NO_PROGRAM_MESSAGE",
				},
				allowInteraction: false,
			});
		}

		WorkspaceState.robot = program.robot;
		WorkspaceState.Mode = Mode.BLOCKS;
		BlocklyState.restore = program.program;
		WorkspaceState.saveState = true;

		AppState.Screen = Screen.WORKSPACE;
		popupState.close();

		return;
	}

	WorkspaceState.robot = robots[value.robot];
	WorkspaceState.Mode = Mode[value.mode];

	if ("content" in value) {
		if (value.mode === "BLOCKS") {
			BlocklyState.restore = JSON.parse(value.content);
		} else {
			WorkspaceState.code = value.content;
		}
	} else {
		if ((await value.fileHandle.requestPermission()) !== "granted") {
			return PopupState.open({
				component: ErrorPopup,
				data: {
					title: "FILE_ACCESS_DENIED_TITLE",
					message: "FILE_ACCESS_DENIED_MESSAGE",
				},
				allowInteraction: false,
			});
		}

		if (!(await WorkspaceState.openFileHandle(value.fileHandle))) return;
	}

	WorkspaceState.saveState = true;

	AppState.Screen = Screen.WORKSPACE;
	popupState.close();
}

type Save = (SavedFile | SavedContent) & { type: string; saveID: number };

// Removing a save can be undone until the popup closes; only then is it deleted.
let removed = $state<Save[]>([]);

function removeSave(save: Save) {
	removed = [...removed, save];
	if (value === save)
		value =
			saveOptions.find(([, s]) => !removed.includes(s as Save))?.[1] ?? "robot";
}

function undoRemove(save: Save) {
	removed = removed.filter((s) => s !== save);
}

onDestroy(async () => {
	for (const save of removed) {
		if ("content" in save) await projectDB.tempSaves.delete(save.saveID);
		else await projectDB.saves.delete(save.saveID);
	}
});

let opening = $state(false);
async function openSelected() {
	opening = true;
	try {
		await open();
	} finally {
		opening = false;
	}
}

// Pre-select the newest save, so "Open project" never opens the browser's port
// picker by surprise. The robot only comes first when it really has a program
// waiting, or when there is nothing else to pick.
function preselect(option: SavedContent | SavedFile | "robot") {
	if (!picked) value = option;
}

async function updatePopup() {
	const newest = saves[0] ?? "robot";

	const program = RobotRestoreState.program;
	// No robot has been checked yet
	if (program === null) return preselect(newest);

	// Still reading the robot: show the newest save in the meantime
	preselect(newest);
	if (await program) return preselect("robot");

	// The robot has no program, so with no saves there is nothing to restore
	if (saves.length === 0) return popupState.close();
	// Its row is gone now, so it can't stay selected either
	if (value === "robot") value = saves[0];
}

$effect(() => {
	track(saves);
	track(RobotRestoreState.program);

	updatePopup().then();
});
</script>

<div class="flex w-[520px] max-w-full flex-col gap-5 p-6 text-center">
	<div class="flex flex-col gap-1.5">
		<h2 class="text-[26px]">{$_("RESTORE_TITLE")}</h2>
		<p class="text-muted-foreground">{$_("RESTORE_DESC")}</p>
	</div>

	<fieldset class="flex flex-col gap-3 text-left">
		<legend class="sr-only">{$_("RESTORE_CHOOSE")}</legend>
		<RobotRestore name="restore" selected={value === 'robot'} onselect={() => pick('robot')} />

		{#if saveOptions.length > 0}
			<ul class="flex max-h-[min(46vh,340px)] flex-col gap-1 overflow-y-auto rounded-2xl bg-surface-strong p-1">
				{#each saveOptions as [name, save] (save.id)}
					{@const robot = robots[save.robot]}
					{@const isRemoved = removed.includes(save as Save)}
					<li>
						{#if isRemoved}
							<div class="flex h-14 items-center justify-between gap-3 rounded-[16px] px-3 text-[14px] text-muted-foreground" role="status">
								<span class="truncate">{$_("SAVE_REMOVED", { values: { name } })}</span>
								<Button variant="ghost" size="xs" onclick={() => undoRemove(save as Save)}><Icon icon={faRotateLeft} />{$_("UNDO")}</Button>
							</div>
						{:else}
							<div class="save-row">
								<label class="flex min-w-0 flex-1 cursor-pointer items-center gap-3 self-stretch pl-3">
									<input type="radio" name="restore" class="sr-only" value={name} checked={value === save} onchange={() => pick(save)} />
									<img src={robot.icon} alt="" class="size-9 shrink-0 object-contain" />
									<span class="flex min-w-0 flex-col">
										<span class="save-name truncate">{name}</span>
										<span class="truncate text-[13px] text-muted-foreground">
											{'content' in save ? $_("TEMP_SAVE") : $_("LOCAL_SAVE")} · {relativeTime(save.date, $locale)}
										</span>
									</span>
								</label>
								<IconButton icon={faXmark} label={$_("REMOVE_SAVE", { values: { name } })} side="left" class="mr-1 text-muted-foreground hover:bg-[color-mix(in_srgb,var(--danger)_12%,transparent)] hover:text-danger" onclick={() => removeSave(save as Save)} />
							</div>
						{/if}
					</li>
				{/each}
			</ul>
		{/if}
	</fieldset>

	<div class="flex justify-center gap-3">
		<Button variant="outline" onclick={cancel}>{$_("START_SOMETHING_NEW")}</Button>
		<Button onclick={openSelected} loading={opening} disabled={!value}>{$_("RESTORE_OPEN")}</Button>
	</div>
</div>

<style>
	.save-row {
		display: flex;
		align-items: center;
		gap: 4px;
		min-height: 56px;
		/* The list is 20px round with 4px padding, so rows are 16px */
		border-radius: 16px;
		border: 2px solid transparent;
		transition:
			background-color 150ms ease-out,
			border-color 150ms ease-out;
	}
	.save-row:hover {
		background: color-mix(in srgb, var(--raised) 60%, transparent);
	}
	.save-row:has(input:checked) {
		background: var(--raised);
		border-color: var(--primary);
	}
	.save-row:has(input:checked) .save-name {
		font-weight: 700;
	}
	.save-row:has(input:focus-visible) {
		box-shadow: 0 0 0 4px color-mix(in srgb, var(--ring) 30%, transparent);
	}
	.save-name {
		font-weight: 500;
	}
</style>
