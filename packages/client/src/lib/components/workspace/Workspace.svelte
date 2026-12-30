<script lang="ts">
import {
	faBook,
	faBug,
	faChalkboardTeacher,
	faCode,
	faGraduationCap,
	faLightbulb,
	faSquarePollHorizontal,
	faTasks,
} from "@fortawesome/free-solid-svg-icons";
import { onDestroy } from "svelte";
import { _ } from "svelte-i18n";
import ComponentRenderer from "$components/app/ComponentRenderer.svelte";
import IconButton from "$components/app/IconButton.svelte";
import Debugger from "$components/core/popups/popups/debugger/Debugger.svelte";
import Dashboard from "$components/core/popups/popups/help/Dashboard.svelte";
import PythonMonitor from "$components/core/popups/popups/PythonMonitor.svelte";
import SerialMonitor from "$components/core/popups/popups/SerialMonitor.svelte";
import Tutorials from "$components/core/popups/popups/tutorials/Tutorials.svelte";
import EmbedSidePanel from "$components/core/sidepanel/EmbedSidePanel.svelte";
import SidePanel from "$components/core/sidepanel/SidePanel.svelte";
import { getBoard, getLibraries, prepareCompiler } from "$domain/compile";
import { inFilter } from "$domain/robots";
import robotsGroups from "$domain/robots.groups";
import { RobotType } from "$domain/robots.types";
import EmbedSvelte from "$state/embed.svelte";
import HelpRobot from "$state/helprobot.svelte";
import PopupState, { Anchor } from "$state/popup.svelte";
import SerialState from "$state/serial.svelte";
import WorkspaceState, { Mode } from "$state/workspace.svelte";
import Code from "./panels/Code.svelte";
import HelpRobotPanel from "./panels/HelpRobot.svelte";
import LibraryManager from "./panels/LibraryManager.svelte";

function openSerial() {
	PopupState.open({
		component: SerialMonitor,
		data: {},
		allowInteraction: true,
	});
}

function openPythonTerminal() {
	PopupState.open({
		component: PythonMonitor,
		data: {},
		allowInteraction: true,
	});
}

function openLibraryManager() {
	WorkspaceState.toggleSidePanel(LibraryManager);
}

// A robot can have different boards, so nothing is loaded until one is connected. The
// blocks set the libraries again after every change, as text only real changes count.
const libraries = $derived(getLibraries().join("\n"));
$effect(() => {
	if (SerialState.port)
		prepareCompiler(getBoard().fqbn, libraries.split("\n").filter(Boolean));
});

HelpRobot.attach(HelpRobotPanel);
// Leaving the editor means another project or robot comes next: the old
// conversation was about other blocks
onDestroy(() => HelpRobot.reset());

function openHelpRobot() {
	WorkspaceState.toggleSidePanel(HelpRobotPanel);
}

function openCode() {
	WorkspaceState.toggleSidePanel(Code);
}

function openDashboard() {
	PopupState.open({
		component: Dashboard,
		data: {},
		allowInteraction: true,
	});
}

function openTutorials() {
	PopupState.open({
		component: Tutorials,
		data: {},
		allowInteraction: true,
		allowOverflow: true,
		// Pinned 16px from the bottom-right corner, whatever the popup's height
		anchor: Anchor.BottomRight,
		position: {
			x: window.innerWidth / 2 - 16,
			y: window.innerHeight / 2 - 16,
		},
	});
}

function openAssignment() {
	WorkspaceState.toggleSidePanel(EmbedSidePanel);
}
</script>

<!-- The side panel is a column next to the editor, so the editor (and Blockly's trash can and zoom buttons) shrinks instead of being covered -->
<div class="flex h-[var(--full-height)] overflow-clip">
	<div class="relative min-w-0 flex-1">
		<ComponentRenderer component={WorkspaceState.Mode} />
		<!-- The ML screen has no workspace tools, so the empty toolbar stays hidden there -->
		<div class="pointer-events-none absolute top-0 right-0 z-[99] p-4" class:hidden={WorkspaceState.Mode === Mode.ML && !EmbedSvelte.sidebar}>
			<div
				role="toolbar"
				aria-orientation="vertical"
				aria-label={$_("WORKSPACE_TOOLS")}
				class="pointer-events-auto flex flex-col gap-1 rounded-[29px] border border-line bg-raised p-1 shadow-card"
			>
				{#if WorkspaceState.Mode === Mode.BLOCKS}
					<IconButton icon={faCode} label={$_("CODE")} side="left" size="icon" active={WorkspaceState.SidePanel === Code} aria-pressed={WorkspaceState.SidePanel === Code} onclick={openCode} />
				{/if}
				{#if WorkspaceState.Mode !== Mode.PYTHON && WorkspaceState.Mode !== Mode.ML}
					<IconButton icon={faSquarePollHorizontal} label={$_("SERIAL_OUTPUT")} side="left" size="icon" onclick={WorkspaceState.robot.type === RobotType.L_MICROPYTHON ? openPythonTerminal : openSerial} />
				{/if}
				{#if WorkspaceState.Mode === Mode.ADVANCED}
					<IconButton icon={faBook} label={$_("LIBRARY_MANAGER")} side="left" size="icon" active={WorkspaceState.SidePanel === LibraryManager} aria-pressed={WorkspaceState.SidePanel === LibraryManager} onclick={openLibraryManager} />
				{/if}
				{#if WorkspaceState.Mode === Mode.BLOCKS && inFilter(WorkspaceState.robot, robotsGroups.HELP_TOOLS)}
					<IconButton icon={faLightbulb} label={$_("HELP_TOOLS")} side="left" size="icon" onclick={openDashboard} />
				{/if}
				{#if WorkspaceState.Mode === Mode.BLOCKS && inFilter(WorkspaceState.robot, robotsGroups.ALL) && !inFilter(WorkspaceState.robot, robotsGroups.HELP_TOOLS)}
					<IconButton icon={faChalkboardTeacher} label={$_("TUTORIALS")} side="left" size="icon" onclick={openTutorials} />
				{/if}
				{#if EmbedSvelte.sidebar}
					<IconButton icon={faTasks} label={$_("ASSIGNMENT")} side="left" size="icon" active={WorkspaceState.SidePanel === EmbedSidePanel} aria-pressed={WorkspaceState.SidePanel === EmbedSidePanel} onclick={openAssignment} />
				{/if}
				{#if HelpRobot.available}
					<IconButton data-testid="helprobot-toggle" icon={faGraduationCap} label={$_("HELPROBOT_TITLE")} side="left" size="icon" active={WorkspaceState.SidePanel === HelpRobotPanel} aria-pressed={WorkspaceState.SidePanel === HelpRobotPanel} onclick={openHelpRobot} />
				{/if}
			</div>
		</div>
	</div>
	{#if WorkspaceState.SidePanel}
		<SidePanel />
	{/if}
</div>
