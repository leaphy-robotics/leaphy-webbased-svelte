<script lang="ts">
import {
	faCheck,
	faCopy,
	faDownload,
	faPlug,
	faRotateRight,
	faSpinner,
	faXmark,
} from "@fortawesome/free-solid-svg-icons";
import { arduino, Dependencies } from "@leaphy-robotics/leaphy-blocks";
import { getContext, onMount } from "svelte";
import { _ } from "svelte-i18n";
import { toast } from "svelte-sonner";
import IconButton from "$components/app/IconButton.svelte";
import ProgressBar from "$components/app/ProgressBar.svelte";
import ErrorPopup from "$components/core/popups/popups/Error.svelte";
import { getRobotState } from "$components/core/popups/popups/uploaders/animationMapping";
import StarlingRobot from "$components/core/popups/popups/uploaders/StarlingRobot.svelte";
import ExtensionState, { extensions } from "$domain/blockly/extensions.svelte";
import { inFilter } from "$domain/robots";
import * as Alert from "$lib/components/ui/alert/index.js";
import { Button } from "$lib/components/ui/button/index.js";
import { Icon } from "$lib/components/ui/icon/index.js";
import AppState from "$state/app.svelte";
import PopupsState, { type PopupState } from "$state/popup.svelte";
import SerialState, {
	Prompt,
	SUPPORTED_VENDOR_IDS,
} from "$state/serial.svelte";
import USBRequestState from "$state/upload.svelte";
import { isUserCancel } from "$state/utils";
import WorkspaceState, { Mode } from "$state/workspace.svelte";
import { downloadDrivers } from "../../../../../drivers";

interface Props {
	getCode?: () => Promise<string> | string;
	program?: Record<string, string>;
	useReservedPort?: boolean;
}
const popupState = getContext<PopupState>("state");
const { getCode, program, useReservedPort = false }: Props = $props();
let progress = $state(0);
let currentState = $state("CONNECTING");
let error = $state<string | null>(null);
let done = $state(false);
let failed = $state(false);

class UploadError extends Error {
	constructor(
		public name: string,
		public description: string,
	) {
		super();
	}
}

async function compile() {
	currentState = "COMPILATION_STARTED";
	let res: Response;

	arduino.boardType = SerialState.board?.id || WorkspaceState.robot.board;
	arduino.robotType = WorkspaceState.robot.id;
	try {
		res = await fetch(`${import.meta.env.VITE_BACKEND_URL}/compile/cpp`, {
			method: "POST",
			headers: {
				"Content-Type": "application/json",
			},
			body: JSON.stringify({
				source_code: await getCode(),
				board: SerialState.board?.fqbn || WorkspaceState.robot.fqbn,
				libraries: [
					...(WorkspaceState.Mode === Mode.ADVANCED
						? [Dependencies.LEAPHY_EXTENSIONS]
						: []),
					...AppState.libraries.installed.map(([name, version]) =>
						version === undefined ? name : `${name}@${version}`,
					),
				],
			}),
		});
	} catch (e) {
		console.error(e);
		throw new UploadError("COMPILATION_FAILED", $_("NO_INTERNET"));
	}

	if (!res.ok) {
		const { detail } = await res.json();
		throw new UploadError("COMPILATION_FAILED", detail);
	}

	return await res.json();
}

async function upload(res: Record<string, string>) {
	currentState = "WAITING_FOR_PORT";
	if (!useReservedPort) await SerialState.ready;
	progress += 100 / 4;

	currentState = "UPDATE_STARTED";
	try {
		const uploadToPort = async (port: NonNullable<typeof SerialState.port>) => {
			const programmer =
				SerialState.board?.programmer || WorkspaceState.robot.programmer;
			await programmer.upload(port, res);
		};
		if (useReservedPort) {
			if (!SerialState.port) throw new Error($_("SERIAL_PORT_DISCONNECTED"));
			if (!SerialState.port.readable || !SerialState.port.writable) {
				await SerialState.port.open({ baudRate: 115200 });
			}
			await uploadToPort(SerialState.port);
		} else {
			await SerialState.withPort(uploadToPort);
		}
	} catch (e) {
		if (e instanceof Error && e.message === "Port already reserved") {
			popupState.close();
			return PopupsState.open({
				component: ErrorPopup,
				data: {
					title: "ROBOT_RESERVED",
					message: "ROBOT_RESERVED_MESSAGE",
				},
				allowInteraction: false,
			});
		}
		console.log(e);
		throw new UploadError("UPDATE_FAILED", e);
	}
}

async function run() {
	progress = 0;
	currentState = "CONNECTING";
	error = null;
	done = false;
	failed = false;
	try {
		try {
			if (!SerialState.port) await SerialState.connect(Prompt.MAYBE);
			progress += 100 / 4;
		} catch {
			throw new UploadError("NO_DEVICE_SELECTED", "");
		}

		const board = SerialState.board || WorkspaceState.robot;
		const incompatibleExtension = ExtensionState.enabled.find(
			(e) => !inFilter(board, extensions.find((ext) => ext.id === e)?.boards),
		);
		if (incompatibleExtension) {
			popupState.close();
			return PopupsState.open({
				component: ErrorPopup,
				data: {
					title: "INVALID_ROBOT_TITLE",
					message: $_("INVALID_ROBOT", {
						values: {
							board: board.name,
							extension:
								extensions.find((ext) => ext.id === incompatibleExtension)
									?.name || $_("UNKNOWN"),
						},
					}),
					showCancel: true,
				},
				allowInteraction: false,
			});
		}

		const res = program || (await compile());
		progress += 100 / 4;

		await upload(res);

		progress = 100;
		currentState = "UPDATE_COMPLETE";
		done = true;
	} catch (e) {
		done = true;
		failed = true;
		currentState = e?.name || "UPDATE_FAILED";
		error = e.description;
	}
}

onMount(run);

// Where the upload is, as a list of steps the student can follow.
const STEPS = [
	{
		label: "UPLOAD_STEP_CONNECT",
		states: ["CONNECTING", "NO_DEVICE_SELECTED"],
	},
	{
		label: "UPLOAD_STEP_COMPILE",
		states: ["COMPILATION_STARTED", "COMPILATION_FAILED"],
	},
	{ label: "UPLOAD_STEP_PORT", states: ["WAITING_FOR_PORT"] },
	{ label: "UPLOAD_STEP_UPLOAD", states: ["UPDATE_STARTED", "UPDATE_FAILED"] },
];
const activeStep = $derived(
	currentState === "UPDATE_COMPLETE"
		? STEPS.length
		: Math.max(
				0,
				STEPS.findIndex((step) => step.states.includes(currentState)),
			),
);
function stepStatus(index: number): "done" | "active" | "failed" | "pending" {
	if (index < activeStep) return "done";
	if (index > activeStep) return "pending";
	return failed ? "failed" : "active";
}

async function copy(text: string) {
	await navigator.clipboard.writeText(text);
	toast.success($_("COPIED"));
}

const robotState = $derived(getRobotState(failed, done, currentState));

// Resolves the popup with whether the upload succeeded, so callers can react to failures
function close() {
	popupState.close(!failed);
}

async function connectUSB() {
	const [device] = await navigator.usb.getDevices();
	if (device) return USBRequestState.respond(device);

	try {
		USBRequestState.respond(
			await navigator.usb.requestDevice({
				filters: SUPPORTED_VENDOR_IDS.map((vendor) => ({
					vendorId: vendor,
				})),
			}),
		);
	} catch (e) {
		// Leave the reconnect button visible so that the user can try again
		if (!isUserCancel(e)) throw e;
	}
}
</script>

<div class="flex w-[520px] max-w-full flex-col gap-6 p-8">
	{#if USBRequestState.respond}
		<div class="flex size-14 items-center justify-center rounded-2xl bg-surface-strong text-dominant"><Icon icon={faPlug} class="size-6" /></div>
		<div class="flex flex-col gap-2">
			<h2>{$_("RECONNECT")}</h2>
			<p class="text-muted-foreground">{$_("RECONNECT_INFO")}</p>
		</div>
		<div class="flex justify-end"><Button onclick={connectUSB}>{$_("RECONNECT")}</Button></div>
	{:else}
		<div class="flex items-center gap-6">
			<div class="flex size-28 shrink-0 items-center justify-center rounded-3xl bg-surface">
				<StarlingRobot state={robotState} />
			</div>
			<div class="flex min-w-0 flex-col gap-2" role="status" aria-live="polite">
				<h2 class={failed ? "text-danger" : ""}>{$_(currentState)}</h2>
				{#if !done}<ProgressBar {progress} />{/if}
			</div>
		</div>

		<ol class="flex flex-col gap-1" aria-label={$_("UPLOAD_STEPS")}>
			{#each STEPS as step, index}
				{@const status = stepStatus(index)}
				<li class="flex min-h-10 items-center gap-3">
					<span
						class="flex size-7 shrink-0 items-center justify-center rounded-full border-2 text-[13px] font-bold transition-colors duration-150
							{status === 'done' ? 'border-success bg-success text-white' : ''}
							{status === 'active' ? 'border-primary text-primary' : ''}
							{status === 'failed' ? 'border-danger bg-danger text-white' : ''}
							{status === 'pending' ? 'border-line text-muted-foreground' : ''}"
						aria-hidden="true"
					>
						{#if status === "done"}<Icon icon={faCheck} class="size-3.5" />
						{:else if status === "failed"}<Icon icon={faXmark} class="size-3.5" />
						{:else if status === "active"}<Icon icon={faSpinner} class="size-3.5 animate-spin" />
						{:else}{index + 1}{/if}
					</span>
					<span class="{status === 'pending' ? 'text-muted-foreground' : 'font-medium'}">{$_(step.label)}</span>
					<span class="sr-only">
						{status === "done" ? $_("STEP_DONE") : status === "failed" ? $_("STEP_FAILED") : status === "active" ? $_("STEP_ACTIVE") : ""}
					</span>
				</li>
			{/each}
		</ol>

		{#if failed && navigator.platform.startsWith("Linux")}
			{@const command = `curl ${new URL(`/fix-linux/${$_("COUNTRY_CODE")}.sh`, window.location.origin)} | bash`}
			<div class="flex flex-col gap-2">
				<div class="flex items-center gap-2 rounded-xl border border-line bg-surface py-1 pr-1 pl-4">
					<code class="flex-1 overflow-x-auto text-[13px] whitespace-nowrap">{command}</code>
					<IconButton icon={faCopy} label={$_("COPY_COMMAND")} side="top" onclick={() => copy(command)} />
				</div>
				<p class="text-[13px] text-muted-foreground">{$_("FIX_LINUX_INFO")}</p>
			</div>
		{/if}

		{#if error}
			<Alert.Root variant="destructive" role="alert">
				<Alert.Description>
					<details class="w-full">
						<summary class="cursor-pointer font-semibold text-danger">{$_("SHOW_DETAILS")}</summary>
						<pre class="mt-3 max-h-48 overflow-auto rounded-lg bg-surface p-3 font-mono text-[12px] whitespace-pre-wrap text-foreground">{error}</pre>
					</details>
				</Alert.Description>
			</Alert.Root>
		{/if}

		{#if done}
			<div class="flex flex-wrap items-center justify-end gap-3">
				{#if failed && navigator.platform.startsWith("Win")}
					<Button variant="ghost" onclick={() => { close(); downloadDrivers(); }}><Icon icon={faDownload} />{$_("DOWNLOAD_DRIVERS")}</Button>
				{/if}
				{#if failed}
					<Button variant="outline" onclick={run}><Icon icon={faRotateRight} />{$_("TRY_AGAIN")}</Button>
				{/if}
				<Button variant={failed ? "secondary" : "default"} onclick={close}>{$_("LEAVE_UPLOADING")}</Button>
			</div>
		{/if}
	{/if}
</div>
