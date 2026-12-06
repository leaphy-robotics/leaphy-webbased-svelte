<script lang="ts">
import { faUsb } from "@fortawesome/free-brands-svg-icons";
import {
	faArrowRight,
	faCircleCheck,
	faTriangleExclamation,
} from "@fortawesome/free-solid-svg-icons";
import { getContext } from "svelte";
import { _ } from "svelte-i18n";
import defaultProgram from "$assets/default-program.json?raw";
import DialogLayout from "$components/app/DialogLayout.svelte";
import Warning from "$components/core/popups/popups/Warning.svelte";
import { isCompatible, replaceWorkspace } from "$domain/blockly/blockly";
import { getSelector, type RobotDevice, type Selector } from "$domain/robots";
import * as Alert from "$lib/components/ui/alert/index.js";
import { Button } from "$lib/components/ui/button/index.js";
import { Icon } from "$lib/components/ui/icon/index.js";
import * as RadioGroup from "$lib/components/ui/radio-group/index.js";
import * as ToggleGroup from "$lib/components/ui/toggle-group/index.js";
import BlocklyState from "$state/blockly.svelte";
import PopupsState, { type PopupState } from "$state/popup.svelte";
import SerialState, { Prompt } from "$state/serial.svelte";
import WorkspaceState, { Mode } from "$state/workspace.svelte";

interface Props {
	connectOverride: boolean;
}

const { connectOverride }: Props = $props();

const categories = getSelector() as Selector[];
let category = $state(
	categories.find((cat) =>
		cat.robots.find((robot) => robot.id === WorkspaceState.robot.id),
	),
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

// The compatibility check reads the Blockly workspace, which isn't reactive.
let recheck = $state(0);

async function selectRobot(id: string) {
	const robot = category.robots.find((robot) => robot.id === id);
	if (!robot) return;

	if (!checkEnabled(robot)) {
		// Keep the old choice until the student agrees to clear the project
		if (!(await disabledSelect())) return;
		recheck++;
	}

	WorkspaceState.robot = robot;
}

function selectCategory(id: string) {
	// A segmented control always keeps one choice; ignore the "deselect" click.
	const next = categories.find((cat) => cat.id === id);
	if (next) category = next;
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
			<ToggleGroup.Root
				type="single"
				spacing={1}
				bind:value={() => category.id, selectCategory}
				class="w-full rounded-full border border-line bg-surface p-1"
			>
				{#each categories as cat (cat.id)}
					<ToggleGroup.Item
						value={cat.id}
						class="h-11 flex-1 cursor-pointer rounded-full px-4 text-[15px] font-semibold text-muted-foreground transition-colors duration-150 hover:bg-surface-strong data-[state=on]:bg-primary data-[state=on]:text-primary-foreground data-[state=on]:hover:bg-primary data-[state=on]:hover:text-primary-foreground"
					>{cat.name}</ToggleGroup.Item>
				{/each}
			</ToggleGroup.Root>
		{/if}
		{#if warning}
			<Alert.Root class="border-warning/40 bg-warning-surface" role="alert">
				<Icon icon={faTriangleExclamation} class="text-warning" />
				<Alert.Description class="text-foreground">{warning}</Alert.Description>
			</Alert.Root>
		{/if}
		<RadioGroup.Root
			class="gap-2"
			aria-label={$_("WHICH_ROBOT")}
			bind:value={() => WorkspaceState.robot?.id ?? "", selectRobot}
		>
			{#key recheck}
				{#each category.robots as robot (robot.id)}
					{@const enabled = checkEnabled(robot)}
					<label
						class="flex min-h-14 cursor-pointer items-center gap-4 rounded-xl border border-line bg-raised px-4 transition-colors duration-150 hover:bg-surface has-[[data-state=checked]]:border-primary has-[[data-state=checked]]:bg-[color-mix(in_srgb,var(--dominant)_7%,var(--raised))] has-focus-visible:ring-4 has-focus-visible:ring-ring/30
							{enabled ? '' : 'opacity-75'}"
					>
						<RadioGroup.Item
							value={robot.id}
							class="size-5 border-2 border-line focus-visible:ring-0 data-[state=checked]:border-primary data-[state=checked]:bg-primary data-[state=checked]:text-primary-foreground"
						/>
						<span class="flex min-w-0 flex-1 items-center justify-between gap-3 text-left">
							<span class="font-semibold">{robot.name}</span>
							{#if !enabled}
								<span class="shrink-0 text-[13px] font-medium text-warning">{$_("INCOMPATIBLE_PROJECT")}</span>
							{/if}
						</span>
					</label>
				{/each}
			{/key}
		</RadioGroup.Root>
	</div>
	{#snippet footer()}
		<Button onclick={start}>{$_("CONTINUE")}<Icon icon={faArrowRight} /></Button>
	{/snippet}
</DialogLayout>
