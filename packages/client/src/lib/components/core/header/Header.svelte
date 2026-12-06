<script lang="ts">
import { faWindows } from "@fortawesome/free-brands-svg-icons";
import {
	faChevronDown,
	faCircleCheck,
	faCode,
	faComment,
	faDownload,
	faEllipsis,
	faEnvelope,
	faFile,
	faFloppyDisk,
	faFolder,
	faGlobe,
	faGraduationCap,
	faLightbulb,
	faMoon,
	faPen,
	faPlay,
	faPlug,
	faProjectDiagram,
	faPuzzlePiece,
	faQuestionCircle,
	faRedo,
	faRobot,
	faSave,
	faSquarePollHorizontal,
	faUndo,
	faUpload,
	faVolumeHigh,
} from "@fortawesome/free-solid-svg-icons";
import { arduino } from "@leaphy-robotics/leaphy-blocks";
import { serialization } from "blockly";
import { tick } from "svelte";
import { _, locale } from "svelte-i18n";
import defaultProgram from "$assets/default-program.json?raw";
import leaphyLogo from "$assets/leaphy-logo.svg";
import IconButton from "$components/app/IconButton.svelte";
import Circuit from "$components/core/popups/popups/Circuit.svelte";
import Connect from "$components/core/popups/popups/Connect.svelte";
import DriverInstall from "$components/core/popups/popups/DriverInstall.svelte";
import ErrorPopup from "$components/core/popups/popups/Error.svelte";
import { replaceWorkspace } from "$domain/blockly/blockly";
import ExtensionState from "$domain/blockly/extensions.svelte";
import { getMissingBlocks } from "$domain/blockly/requiredBlocks";
import { PermissionDeniedError } from "$domain/handles";
import { RobotType } from "$domain/robots.types";
import { Button } from "$lib/components/ui/button/index.js";
import * as DropdownMenu from "$lib/components/ui/dropdown-menu/index.js";
import { Icon } from "$lib/components/ui/icon/index.js";
import AppState, { Screen, Theme } from "$state/app.svelte";
import BlocklyState from "$state/blockly.svelte";
import EmbedState from "$state/embed.svelte";
import MLState from "$state/ml.svelte";
import PopupState from "$state/popup.svelte";
import SerialState, { Prompt } from "$state/serial.svelte";
import { isUserCancel, track } from "$state/utils";
import WorkspaceState, { Mode } from "$state/workspace.svelte";
import { downloadDrivers } from "../../../drivers";
import MicroPythonIO from "../../../micropython";
import About from "../popups/popups/About.svelte";
import Examples from "../popups/popups/Examples.svelte";
import ESPProgrammer from "../popups/popups/esp-programmer/ESPProgrammer.svelte";
import Feedback from "../popups/popups/Feedback.svelte";
import MissingBlocks from "../popups/popups/MissingBlocks.svelte";
import SaveProject from "../popups/popups/Prompt.svelte";
import UploadLog from "../popups/popups/UploadLog.svelte";
import Uploader from "../popups/popups/uploaders/Uploader.svelte";
import Warning from "../popups/popups/Warning.svelte";

/**
 * Tell the student about blocks the program needs but doesn't have. Resolves to
 * whether to continue: never when a required block is missing.
 */
async function checkMissingBlocks(): Promise<boolean> {
	if (WorkspaceState.Mode !== Mode.BLOCKS) return true;

	const missing = getMissingBlocks(BlocklyState.workspace);
	if (missing.length === 0) return true;

	return !!(await PopupState.open({
		component: MissingBlocks,
		data: { missing },
		allowInteraction: false,
	}));
}

/**
 * Some students turned on the ML extension once and never use it, so uploading asks
 * for classes and a classify block they don't need. Offer to turn it off instead.
 * Resolves to whether to continue uploading.
 */
async function checkUnusedML(): Promise<boolean> {
	if (!MLState.enabled || WorkspaceState.Mode !== Mode.BLOCKS) return true;

	const usesML =
		BlocklyState.workspace.getBlocksByType("ml_classify").length > 0 ||
		BlocklyState.workspace.getBlocksByType("ml_certainty").length > 0;
	if (usesML) return true;

	const turnOff = await PopupState.open({
		component: Warning,
		data: {
			title: "ML_UNUSED_TITLE",
			message: "ML_UNUSED_DESCRIPTION",
			confirm: "ML_UNUSED_TURN_OFF",
		},
		allowInteraction: false,
	});
	if (!turnOff) return false;

	ExtensionState.toggle("l_ml");
	return true;
}

async function upload() {
	if (!(await checkUnusedML())) return;
	if (!(await checkMissingBlocks())) return;

	if (MLState.enabled) {
		if (MLState.classes.length < 2) {
			return PopupState.open({
				component: ErrorPopup,
				data: {
					title: "ML_NO_CLASSES_TITLE",
					message: "ML_NO_CLASSES_DESCRIPTION",
				},
				allowInteraction: false,
			});
		}

		if (WorkspaceState.Mode === Mode.BLOCKS) WorkspaceState.Mode = Mode.ML;
		else {
			BlocklyState.restore = serialization.workspaces.save(
				BlocklyState.workspace,
			);
			WorkspaceState.Mode = Mode.BLOCKS;
		}

		return;
	}

	window._paq.push(["trackEvent", "Main", "UploadClicked"]);

	PopupState.open({
		component: Uploader,
		dismissible: false,
		data: {
			getCode: async () => {
				if (WorkspaceState.Mode !== Mode.BLOCKS) {
					return WorkspaceState.code;
				}

				const cs = new CompressionStream("gzip");

				const stream = new Blob([
					JSON.stringify(serialization.workspaces.save(BlocklyState.workspace)),
				])
					.stream()
					.pipeThrough(cs);

				const compressedBlob = await new Response(stream).blob();
				const arrayBuffer = await compressedBlob.arrayBuffer();

				arduino.program = new Uint8Array(arrayBuffer);
				const code = arduino.workspaceToCode(BlocklyState.workspace);
				AppState.libraries.clear();
				AppState.libraries.install(...arduino.getDependencies());
				arduino.program = null;

				return code;
			},
		},
		allowInteraction: false,
	});
}

async function connect() {
	if (WorkspaceState.Mode === Mode.ADVANCED)
		PopupState.open({
			component: Connect,
			data: {},
			allowInteraction: false,
		});
	else await SerialState.connectWithFeedback(Prompt.ALWAYS);
}

async function changeRobot() {
	PopupState.clear();

	await WorkspaceState.tempSave();
	WorkspaceState.handle = undefined;
	WorkspaceState.handleSave = undefined;

	AppState.Screen = Screen.START;
}

async function newProject() {
	PopupState.clear();

	// Only ask when there's real work to lose: more than an empty project, not yet saved
	if (!WorkspaceState.isEmpty() && !WorkspaceState.saveState) {
		const ok = await PopupState.open({
			component: Warning,
			data: {
				title: "NEW_PROJECT_TITLE",
				message: isCodeMode
					? "NEW_PROJECT_DESC_CODE"
					: "NEW_PROJECT_DESC_BLOCKS",
				confirm: "NEW_PROJECT_CONFIRM",
			},
			allowInteraction: false,
		});
		if (!ok) return;
	}

	WorkspaceState.handle = undefined;
	WorkspaceState.handleSave = undefined;

	WorkspaceState.code = "";
	// C++ and Python projects can be open without a Blockly workspace
	if (BlocklyState.workspace) {
		replaceWorkspace(JSON.parse(defaultProgram), BlocklyState.workspace);
	}

	// A fresh project has nothing to save yet
	WorkspaceState.saveState = true;
}

async function saveProjectAs() {
	const name = await PopupState.open({
		component: SaveProject,
		data: {
			name: "SAVEAS",
			placeholder: "GIVE_FILENAME",
			confirm: "SAVE",
			requireValue: true,
		},
		allowInteraction: false,
	});
	if (!name) return;

	let extension = WorkspaceState.robot.id;
	if (WorkspaceState.Mode === Mode.ADVANCED) extension = "ino";
	if (WorkspaceState.Mode === Mode.PYTHON) extension = "py";

	const url = URL.createObjectURL(
		new Blob([WorkspaceState.serialize()], { type: "text/plain" }),
	);
	const link = document.createElement("a");
	link.href = url;
	link.download = `${name}.${extension}`;
	link.click();
	URL.revokeObjectURL(url);
	link.remove();

	WorkspaceState.saveState = true;
}

async function openProject() {
	if ("showOpenFilePicker" in window) {
		let file: FileSystemFileHandle;
		try {
			[file] = await window.showOpenFilePicker();
		} catch (e) {
			if (isUserCancel(e)) return;
			throw e;
		}

		await WorkspaceState.openFileHandle(file);
	} else {
		const file = await new Promise<File>((res) => {
			const input = document.createElement("input");
			input.style.display = "none";
			input.type = "file";
			input.addEventListener("cancel", () => res(null));
			input.addEventListener("change", () => {
				if (input.files.length === 1) {
					console.log("File selected: ", input.files[0]);
					res(input.files[0]);
				}
			});
			input.click();
		});

		if (!file) return;
		WorkspaceState.open(file.name, await file.text());
	}
}

async function saveProject() {
	if (!WorkspaceState.handle) return;

	try {
		await WorkspaceState.handle.write(WorkspaceState.serialize());
	} catch (e) {
		if (!(e instanceof PermissionDeniedError)) throw e;

		// Give the user another way to keep their work
		await PopupState.open({
			component: ErrorPopup,
			data: {
				title: "FILE_ACCESS_DENIED_TITLE",
				message: "FILE_ACCESS_DENIED_MESSAGE",
			},
			allowInteraction: false,
		});
		return saveProjectAs();
	}

	await WorkspaceState.updateFileHandle();
	WorkspaceState.saveState = true;
}

function saveDynamic() {
	if (WorkspaceState.handle) return saveProject();

	return saveProjectAs();
}

function examples() {
	PopupState.open({
		component: Examples,
		data: {},
		allowInteraction: true,
	});
}

function setLocale(language: string) {
	locale.set(language);
	localStorage.setItem("language", language);
}

function log() {
	PopupState.open({
		component: UploadLog,
		data: {},
		allowInteraction: true,
	});
}

function driverHelp() {
	PopupState.open({
		component: DriverInstall,
		data: {},
		allowInteraction: true,
	});
}

function discord() {
	window.open("https://discord.com/invite/Yeg7Kkrq5W", "_blank").focus();
}
function email() {
	window.open("mailto:helpdesk@leaphy.org", "_blank").focus();
}

function feedback() {
	PopupState.open({
		component: Feedback,
		data: {},
		allowInteraction: false,
	});
}

function about() {
	PopupState.open({
		component: About,
		data: {},
		allowInteraction: true,
	});
}

function undo() {
	BlocklyState.workspace?.undo(false);
}

function redo() {
	BlocklyState.workspace?.undo(true);
}

async function blocks() {
	PopupState.clear();
	if (!WorkspaceState.saveState) {
		const choice = await PopupState.open({
			component: Warning,
			data: {
				title: "CONFIRMEDITORCHANGE_TITLE",
				message: "EDITORCHANGEINSTRUCTIONS",
				cancelLabel: "EDITORCHANGE_CANCEL",
				extra: "EDITORCHANGE_SAVE",
				confirm: "EDITORCHANGE_CONFIRM",
			},
			allowInteraction: false,
		});
		// "Save first" saves the code and stays in the code editor
		if (choice === "extra") return saveDynamic();
		if (!choice) return;
	}

	await WorkspaceState.tempSave();
	BlocklyState.restore = JSON.parse(await WorkspaceState.loadBlocks());
	WorkspaceState.Mode = Mode.BLOCKS;
}

async function cpp() {
	PopupState.clear();
	await WorkspaceState.tempSave();
	WorkspaceState.Mode = Mode.ADVANCED;
}

async function python() {
	PopupState.clear();
	await WorkspaceState.tempSave();
	WorkspaceState.Mode = Mode.PYTHON;
}

async function connectPython() {
	try {
		await SerialState.connect(Prompt.MAYBE);
	} catch {
		return;
	}

	const io = new MicroPythonIO();
	await io.initialize();
	WorkspaceState.microPythonIO = io;
}

function runPython() {
	const io = WorkspaceState.microPythonIO;
	if (WorkspaceState.microPythonRun) {
		WorkspaceState.microPythonRun.signalRestart();
	}
	WorkspaceState.microPythonRun = io.runCode(WorkspaceState.code);
}

async function openCircuitPopup() {
	await PopupState.open({
		component: Circuit,
		data: {},
		allowInteraction: true,
	});
}

function openESPProgrammerPopup() {
	PopupState.open({
		component: ESPProgrammer,
		data: {},
		allowInteraction: true,
	});
}

const inWorkspace = $derived(AppState.Screen === Screen.WORKSPACE);
const isCodeMode = $derived(
	WorkspaceState.Mode === Mode.ADVANCED || WorkspaceState.Mode === Mode.PYTHON,
);
const runsPython = $derived(
	WorkspaceState.Mode === Mode.PYTHON ||
		(WorkspaceState.Mode === Mode.BLOCKS &&
			WorkspaceState.robot?.type === RobotType.L_MICROPYTHON),
);
const showEditorSwitch = $derived(
	WorkspaceState.Mode === Mode.BLOCKS || isCodeMode,
);
let connecting = $state(false);
let moreOpen = $state(false);

// Show every label that fits. When the header overflows (narrow window, long
// translations) collapse step by step: 1 chevrons + Save label, 2 Connect and
// Blocks/Code labels, 3 Tips/More labels, 4 logo and the Project label.
let headerEl = $state<HTMLElement>();
let compact = $state(0);
let fitting = false;

async function fit() {
	if (!headerEl || fitting) return;
	fitting = true;
	compact = 0;
	await tick();
	while (headerEl.scrollWidth > headerEl.clientWidth + 1 && compact < 4) {
		compact++;
		await tick();
	}
	fitting = false;
}

$effect(() => {
	if (!headerEl) return;
	const observer = new ResizeObserver(() => requestAnimationFrame(fit));
	observer.observe(headerEl);
	return () => observer.disconnect();
});

$effect(() => {
	// Re-fit when the content of the header changes
	track($locale);
	track(AppState.Screen);
	track(WorkspaceState.Mode);
	track(SerialState.status);
	track(MLState.enabled);
	track(WorkspaceState.microPythonIO);
	requestAnimationFrame(fit);
});

async function connectWithState() {
	connecting = true;
	try {
		await connect();
	} finally {
		connecting = false;
	}
}

function toCode() {
	if (WorkspaceState.Mode !== Mode.BLOCKS) return;
	return WorkspaceState.robot.type === RobotType.L_MICROPYTHON
		? python()
		: cpp();
}

function toBlocks() {
	if (!isCodeMode) return;
	return blocks();
}
</script>

<header
	bind:this={headerEl}
	class="app-header relative z-10 flex h-(--header-height) items-center justify-between gap-2 px-3"
>
	<div class="flex shrink-0 items-center gap-1">
		<span
			role="img"
			aria-label="Leaphy EasyBloqs"
			class="logo mr-2 h-4 shrink-0 bg-white {inWorkspace && compact >= 4 ? 'hidden' : 'block'}"
			style:mask-image="url({leaphyLogo})"
			style:-webkit-mask-image="url({leaphyLogo})"
		></span>

		{#if inWorkspace}
			<nav class="flex items-center" aria-label={$_("PROJECT")}>
				<DropdownMenu.Root>
					<DropdownMenu.Trigger>
						{#snippet child({ props })}
							<Button {...props} variant="ghost" size="sm" class="gap-2 px-2" aria-label={$_("PROJECT")}>
								<Icon icon={faFolder} class="size-3.5" />
								{#if compact < 4}<span>{$_("PROJECT")}</span>{/if}
								{#if compact < 1}<Icon icon={faChevronDown} class="size-2.5 opacity-70" />{/if}
							</Button>
						{/snippet}
					</DropdownMenu.Trigger>
					<DropdownMenu.Content align="start">
						<DropdownMenu.Item onSelect={newProject}><Icon icon={faFile} />{$_("NEW")}</DropdownMenu.Item>
						<DropdownMenu.Item onSelect={openProject}><Icon icon={faFolder} />{$_("OPEN")}</DropdownMenu.Item>
						<DropdownMenu.Separator />
						<DropdownMenu.Item onSelect={saveProject} disabled={!WorkspaceState.handle}><Icon icon={faFloppyDisk} />{$_("SAVE")}</DropdownMenu.Item>
						<DropdownMenu.Item onSelect={saveProjectAs}><Icon icon={faDownload} />{$_("SAVEAS")}</DropdownMenu.Item>
						<DropdownMenu.Separator />
						<DropdownMenu.Item onSelect={changeRobot} disabled={EmbedState.isEmbedded}><Icon icon={faRobot} />{$_("CHANGE_ROBOT")}</DropdownMenu.Item>
					</DropdownMenu.Content>
				</DropdownMenu.Root>

				<DropdownMenu.Root>
					<DropdownMenu.Trigger>
						{#snippet child({ props })}
							<Button {...props} variant="ghost" size="sm" class="gap-2 px-2" aria-label={$_("HELP")}>
								<Icon icon={faLightbulb} class="size-3.5" />
								{#if compact < 3}<span>{$_("HELP")}</span>{/if}
								{#if compact < 1}<Icon icon={faChevronDown} class="size-2.5 opacity-70" />{/if}
							</Button>
						{/snippet}
					</DropdownMenu.Trigger>
					<DropdownMenu.Content align="start">
						{#if WorkspaceState.Mode === Mode.BLOCKS}
							<DropdownMenu.Item onSelect={examples}><Icon icon={faGraduationCap} />{$_("EXAMPLES")}</DropdownMenu.Item>
							{#if arduino.builder}
								<DropdownMenu.Item onSelect={openCircuitPopup}><Icon icon={faProjectDiagram} />{$_("CIRCUIT")}</DropdownMenu.Item>
							{/if}
							<DropdownMenu.Separator />
						{/if}
						<DropdownMenu.Item onSelect={driverHelp}><Icon icon={faWindows} />{$_("DRIVER_INSTALL_TITLE")}</DropdownMenu.Item>
						<DropdownMenu.Item onSelect={discord}><Icon icon={faQuestionCircle} />{$_("HELP_FORUM")}</DropdownMenu.Item>
						<DropdownMenu.Item onSelect={email}>
							<Icon icon={faEnvelope} />
							<span class="flex flex-col">
								{$_("EMAIL")}
								<span class="text-[13px] text-muted-foreground">helpdesk@leaphy.org</span>
							</span>
						</DropdownMenu.Item>
						<DropdownMenu.Item onSelect={feedback}><Icon icon={faComment} />{$_("FEEDBACK")}</DropdownMenu.Item>
					</DropdownMenu.Content>
				</DropdownMenu.Root>

				<DropdownMenu.Root bind:open={moreOpen}>
					<DropdownMenu.Trigger>
						{#snippet child({ props })}
							<Button {...props} variant="ghost" size="sm" class="gap-2 px-2" aria-label={$_("MORE")}>
								<Icon icon={faEllipsis} class="size-3.5" />
								{#if compact < 3}<span>{$_("MORE")}</span>{/if}
								{#if compact < 1}<Icon icon={faChevronDown} class="size-2.5 opacity-70" />{/if}
							</Button>
						{/snippet}
					</DropdownMenu.Trigger>
					<DropdownMenu.Content align="start">
						<DropdownMenu.Item onSelect={about}><Icon icon={faQuestionCircle} />{$_("MORE_ABOUT")}</DropdownMenu.Item>
						<DropdownMenu.Sub>
							<DropdownMenu.SubTrigger disabled={EmbedState.isEmbedded}><Icon icon={faGlobe} />{$_("LANGUAGE")}</DropdownMenu.SubTrigger>
							<DropdownMenu.SubContent>
								<DropdownMenu.RadioGroup value={$locale} onValueChange={(language) => { setLocale(language); moreOpen = false; }}>
									<DropdownMenu.RadioItem value="en">English</DropdownMenu.RadioItem>
									<DropdownMenu.RadioItem value="nl">Nederlands</DropdownMenu.RadioItem>
									<DropdownMenu.RadioItem value="ua">Українська</DropdownMenu.RadioItem>
								</DropdownMenu.RadioGroup>
							</DropdownMenu.SubContent>
						</DropdownMenu.Sub>
						<DropdownMenu.Sub>
							<DropdownMenu.SubTrigger><Icon icon={AppState.theme === Theme.LIGHT ? faLightbulb : faMoon} />{$_("THEME")}</DropdownMenu.SubTrigger>
							<DropdownMenu.SubContent>
								<DropdownMenu.RadioGroup value={AppState.theme} onValueChange={(theme) => { AppState.theme = theme as Theme; moreOpen = false; }}>
									<DropdownMenu.RadioItem value={Theme.LIGHT}>{$_("LIGHT_THEME")}</DropdownMenu.RadioItem>
									<DropdownMenu.RadioItem value={Theme.DARK}>{$_("DARK_THEME")}</DropdownMenu.RadioItem>
								</DropdownMenu.RadioGroup>
							</DropdownMenu.SubContent>
						</DropdownMenu.Sub>
						<DropdownMenu.CheckboxItem closeOnSelect={false} bind:checked={BlocklyState.audio}>
							<Icon icon={faVolumeHigh} />{$_("SOUND")}
						</DropdownMenu.CheckboxItem>
						<DropdownMenu.Separator />
						<DropdownMenu.Item onSelect={log}><Icon icon={faSquarePollHorizontal} />{$_("VIEW_LOG")}</DropdownMenu.Item>
						{#if navigator.platform.startsWith("Win")}
							<DropdownMenu.Item onSelect={downloadDrivers}><Icon icon={faDownload} />{$_("DOWNLOAD_DRIVERS")}</DropdownMenu.Item>
						{/if}
						<DropdownMenu.Item onSelect={openESPProgrammerPopup}><Icon icon={faRobot} />{$_("ESP_PROGRAMMER")}</DropdownMenu.Item>
					</DropdownMenu.Content>
				</DropdownMenu.Root>
			</nav>

			{#if WorkspaceState.Mode !== Mode.PYTHON}
								{#if SerialState.status === "ready"}
					<Button variant="ghost" size="sm" onclick={connectWithState} class="px-3" aria-label={$_("ROBOT_CONNECTED")} title={$_("ROBOT_CONNECTED")}>
						<span class="relative flex size-4 items-center justify-center">
							<Icon icon={faPlug} class="size-3.5" />
							<span class="absolute -right-0.5 -bottom-0.5 size-2.5 rounded-full border-2 border-dominant bg-success"></span>
						</span>
						{#if compact < 2}<span>{$_("ROBOT_CONNECTED")}</span>{/if}
					</Button>
				{:else}
					<Button variant="outline" size="sm" onclick={connectWithState} loading={connecting || SerialState.status === "connecting"} class="px-3" aria-label={$_("CONNECT_ROBOT")} title={$_("CONNECT_ROBOT")}>
						<Icon icon={faPlug} class="size-3.5" />
						{#if compact < 2}<span>{$_("CONNECT_ROBOT")}</span>{/if}
					</Button>
				{/if}
			{/if}
		{/if}
	</div>

	{#if inWorkspace}
		<div class="flex shrink-0 items-center gap-1">
			{#if WorkspaceState.Mode === Mode.BLOCKS}
				<div class="flex items-center">
					<IconButton icon={faUndo} label={$_("UNDO")} size="icon-xs" class="size-8" onclick={undo} disabled={!BlocklyState.canUndo} />
					<IconButton icon={faRedo} label={$_("REDO")} size="icon-xs" class="size-8" onclick={redo} disabled={!BlocklyState.canRedo} />
				</div>
			{/if}

			{#if showEditorSwitch}
				<!-- Segmented control: 44px pills in a track with 4px padding and a 1px border -->
				<div role="group" aria-label={$_("EDITOR_VIEW")} class="flex h-9 items-center gap-0.5 rounded-full border border-line bg-surface p-[2px]">
					<button
						type="button"
						aria-pressed={WorkspaceState.Mode === Mode.BLOCKS}
						disabled={EmbedState.isEmbedded}
						onclick={toBlocks}
						title={$_("BLOCKS")}
						class="segment"
					>
						<Icon icon={faPuzzlePiece} class="size-3.5" />
						<span class={compact >= 2 ? "sr-only" : ""}>{$_("BLOCKS")}</span>
					</button>
					<button
						type="button"
						aria-pressed={isCodeMode}
						disabled={EmbedState.isEmbedded}
						onclick={toCode}
						title={$_("CODE")}
						class="segment"
					>
						<Icon icon={faCode} class="size-3.5" />
						<span class={compact >= 2 ? "sr-only" : ""}>{$_("CODE")}</span>
					</button>
				</div>
			{/if}

			<Button variant="outline" size="sm" onclick={saveDynamic} class="relative px-3" aria-label={$_("SAVE")} title={$_("SAVE")} aria-describedby="save-state">
				<Icon icon={faSave} class="size-4" />
				{#if compact < 1}<span>{$_("SAVE")}</span>{/if}
				{#if !WorkspaceState.saveState}
					<span class="absolute -top-0.5 -right-0.5 size-3 rounded-full border-2 border-dominant bg-warning" aria-hidden="true"></span>
				{/if}
				<span id="save-state" class="sr-only">{$_(WorkspaceState.saveState ? "ALL_SAVED" : "UNSAVED_CHANGES")}</span>
			</Button>

			{#if runsPython}
				{#if WorkspaceState.microPythonIO}
					<Button size="sm" onclick={runPython}><Icon icon={faPlay} />{$_("RUN_CODE")}</Button>
				{:else}
					<Button size="sm" onclick={connectPython}><Icon icon={faPlug} />{$_("CONNECT_PYTHON_ROBOT")}</Button>
				{/if}
			{:else if WorkspaceState.Mode === Mode.ML}
				<Button size="sm" onclick={upload}>{$_("ML_CLOSE")}</Button>
			{:else}
				<Button size="sm" onclick={upload}>
					<Icon icon={MLState.enabled ? faRobot : faUpload} />
					{MLState.enabled ? $_("ML_OPEN") : $_("UPLOAD")}
				</Button>
			{/if}

			{#if EmbedState.action}
				<Button variant="secondary" size="sm" onclick={() => EmbedState.callAction()}>
					<Icon icon={faCircleCheck} />{EmbedState.action}
				</Button>
			{/if}
		</div>
	{/if}
</header>

<style>
	/* The header is a dominant colour band: controls inside it read white-on-teal. */
	.app-header {
		background: var(--dominant);
		--foreground: #ffffff;
		--muted-foreground: rgb(255 255 255 / 0.78);
		--line: rgb(255 255 255 / 0.32);
		--surface: rgb(255 255 255 / 0.1);
		--surface-strong: rgb(255 255 255 / 0.16);
		--raised: rgb(255 255 255 / 0.06);
		--primary: #ffffff;
		--primary-foreground: var(--dominant);
		--dominant-press: rgb(0 0 0 / 0.28);
		--key-edge: rgb(255 255 255 / 0.32);
		--key-edge-hover: rgb(255 255 255 / 0.5);
		--ring: #ffffff;
		/* Status dots need the brighter tints to show on the teal band */
		--success: var(--success-on-dominant);
		--warning: var(--warning-on-dominant);
		color: #ffffff;
	}
	.app-header :global([data-slot="button"]) {
		font-size: 13px;
	}
	.app-header :global([data-slot="button"]:not([class*="px-"])) {
		padding-inline: 12px;
	}

	.logo {
		aspect-ratio: 274 / 22;
		mask-repeat: no-repeat;
		mask-size: contain;
		-webkit-mask-repeat: no-repeat;
		-webkit-mask-size: contain;
	}

	.segment {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		gap: 8px;
		height: 30px;
		min-width: 30px;
		padding: 0 12px;
		border-radius: 9999px;
		font-size: 13px;
		font-weight: 600;
		color: var(--muted-foreground);
		cursor: pointer;
		transition:
			background-color 150ms ease-out,
			color 150ms ease-out;
	}
	.segment:hover:not(:disabled):not([aria-pressed="true"]) {
		color: var(--foreground);
		background: var(--surface-strong);
	}
	.segment[aria-pressed="true"] {
		background: var(--primary);
		color: var(--primary-foreground);
	}
	.segment:disabled {
		cursor: not-allowed;
		opacity: 0.5;
	}
	.segment[aria-pressed="true"]:disabled {
		opacity: 1;
	}
</style>
