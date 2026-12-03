<script lang="ts">
import { faUsb } from "@fortawesome/free-brands-svg-icons";
import { faArrowRight, faCircleCheck } from "@fortawesome/free-solid-svg-icons";
import { getContext } from "svelte";
import { _ } from "svelte-i18n";
import defaultProgram from "$assets/default-program.json?raw";
import ChipSelect from "$components/app/ChipSelect.svelte";
import DialogLayout from "$components/app/DialogLayout.svelte";
import ListSelect from "$components/app/ListSelect.svelte";
import Warning from "$components/core/popups/popups/Warning.svelte";
import { isCompatible, replaceWorkspace } from "$domain/blockly/blockly";
import { getSelector, type RobotDevice, type Selector } from "$domain/robots";
import { Button } from "$lib/components/ui/button/index.js";
import { Icon } from "$lib/components/ui/icon/index.js";
import BlocklyState from "$state/blockly.svelte";
import PopupsState, { type PopupState } from "$state/popup.svelte";
import SerialState, { Prompt } from "$state/serial.svelte";
import WorkspaceState, { Mode } from "$state/workspace.svelte";

interface Props {
	connectOverride: boolean;
}

const { connectOverride }: Props = $props();

const categories = getSelector() as Selector[];
const categoriesFilter = $derived(
	categories.map((cat) => [cat.name, cat] as [string, Selector]),
);
let category = $state(
	categories.find((cat) =>
		cat.robots.find((robot) => robot.id === WorkspaceState.robot.id),
	),
);

const values = $derived(
	category.robots.map((robot) => [robot.name, robot] as [string, RobotDevice]),
);

const popupState = getContext<PopupState>("state");
function start() {
	window._paq.push(["trackEvent", "SelectRobot", WorkspaceState.robot.name]);
	popupState.close();
}

$effect(() => {
	if (!connectOverride || !SerialState.board) return;

	const robotDevice = WorkspaceState.robot;
	const robotType = getSelector()
		.find((category) =>
			category.robots.find((robot) => robot.id === robotDevice.id),
		)
		.robots.find((robot) => robot.board === SerialState.board.board);

	if (robotType) WorkspaceState.robot = robotType;
});

const warning = $derived(
	SerialState.board &&
		WorkspaceState.robot &&
		SerialState.board.board !== WorkspaceState.robot.board
		? $_("INVALID_ROBOT", {
				values: {
					robot: WorkspaceState.robot.name,
					board: SerialState.board.name,
				},
			})
		: undefined,
);

function checkEnabled(robot: RobotDevice): boolean {
	if (WorkspaceState.Mode !== Mode.BLOCKS) return true;

	return BlocklyState.workspace
		? isCompatible(BlocklyState.workspace, robot)
		: true;
}

async function disabledSelect() {
	const value = await PopupsState.open({
		component: Warning,
		data: {
			title: "CLEAR_PROJECT",
			message: "CLEAR_PROJECT_DESC",
			showCancel: true,
		},
		allowInteraction: false,
	});
	if (!value) return false;

	replaceWorkspace(JSON.parse(defaultProgram), BlocklyState.workspace);
	WorkspaceState.handle = undefined;
	WorkspaceState.handleSave = undefined;
	return true;
}
</script>

<DialogLayout title={$_("WHICH_ROBOT")} width="w-[520px]">
	<div class="flex flex-col gap-4">
		<button
			type="button"
			onclick={() => SerialState.connectWithFeedback(Prompt.ALWAYS)}
			class="flex min-h-16 cursor-pointer items-center gap-4 rounded-2xl border px-4 text-left transition-colors duration-150
				{SerialState.port ? 'border-success/40 bg-[color-mix(in_srgb,var(--success)_8%,var(--raised))]' : 'border-dashed border-line hover:bg-surface'}"
		>
			<span class="flex size-10 items-center justify-center rounded-xl {SerialState.port ? 'text-success' : 'bg-surface-strong text-dominant'}">
				<Icon icon={SerialState.port ? faCircleCheck : faUsb} class="size-5" />
			</span>
			<span class="flex flex-1 flex-col">
				<span class="font-semibold">{SerialState.port ? SerialState.board?.name || $_("UNKNOWN_BOARD") : $_("NOT_CONNECTED")}</span>
				<span class="text-[13px] text-muted-foreground">{SerialState.port ? $_("ROBOT_CONNECTED") : $_("CONNECT_ROBOT")}</span>
			</span>
		</button>
		{#if categories.length > 1}
			<ChipSelect options={categoriesFilter} bind:value={category} />
		{/if}
		<ListSelect {warning} options={values} {checkEnabled} disabledText={$_("INCOMPATIBLE_PROJECT")} {disabledSelect} bind:value={WorkspaceState.robot} />
	</div>
	{#snippet footer()}
		<Button onclick={start}>{$_("CONTINUE")}<Icon icon={faArrowRight} /></Button>
	{/snippet}
</DialogLayout>
