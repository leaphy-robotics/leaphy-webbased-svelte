<script lang="ts">
import {
	faCheck,
	faCopy,
	faDownload,
	faPlug,
	faRotateRight,
	faXmark,
} from "@fortawesome/free-solid-svg-icons";
import { arduino, Dependencies } from "@leaphy-robotics/leaphy-blocks";
import { getContext, onMount } from "svelte";
import { _ } from "svelte-i18n";
import { toast } from "svelte-sonner";
import IconButton from "$components/app/IconButton.svelte";
import ErrorPopup from "$components/core/popups/popups/Error.svelte";
import UploadRobot, {
	type UploadScene,
} from "$components/core/popups/popups/uploaders/UploadRobot.svelte";
import ExtensionState, { extensions } from "$domain/blockly/extensions.svelte";
import { inFilter } from "$domain/robots";
import { Button } from "$lib/components/ui/button/index.js";
import { Icon } from "$lib/components/ui/icon/index.js";
import AppState from "$state/app.svelte";
import LastUpload from "$state/lastUpload.svelte";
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
		throw new UploadError("COMPILATION_OFFLINE", $_("NO_INTERNET"));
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

	currentState = "UPDATE_STARTED";
	// The old program's sensors and values are gone once the new one lands. The new
	// program announces its own when it starts, so the debugger waits for that.
	SerialState.log.debugger.clear();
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
	currentState = "CONNECTING";
	error = null;
	done = false;
	failed = false;
	LastUpload.start();
	try {
		try {
			if (!SerialState.port) await SerialState.connect(Prompt.MAYBE);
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

		await upload(res);

		currentState = "UPDATE_COMPLETE";
		done = true;
		LastUpload.succeeded();
	} catch (e) {
		done = true;
		failed = true;
		currentState = e?.name || "UPDATE_FAILED";
		error = e.description;
		LastUpload.failed(currentState, e?.description ?? e);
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
		states: [
			"COMPILATION_STARTED",
			"COMPILATION_FAILED",
			"COMPILATION_OFFLINE",
		],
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

// What the illustration acts out, and what the title says, for each state.
const scene = $derived.by<UploadScene>(() => {
	if (failed) return "error";
	if (done) return "done";
	if (currentState === "COMPILATION_STARTED") return "compiling";
	if (currentState === "WAITING_FOR_PORT") return "ready";
	if (currentState === "UPDATE_STARTED") return "uploading";
	return "connecting";
});
const cause = $derived(
	currentState === "COMPILATION_FAILED"
		? "code"
		: currentState === "COMPILATION_OFFLINE"
			? "offline"
			: "robot",
);
const copyKey = $derived.by(() => {
	if (!failed) {
		return {
			connecting: "CONNECT",
			compiling: "COMPILE",
			ready: "PORT",
			uploading: "UPLOAD",
			done: "DONE",
			error: "ROBOT_ERROR",
		}[scene];
	}
	if (currentState === "NO_DEVICE_SELECTED") return "NO_ROBOT";
	if (cause === "code") return "CODE_ERROR";
	if (cause === "offline") return "OFFLINE";
	return "ROBOT_ERROR";
});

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

{#if USBRequestState.respond}
	<div class="flex w-[480px] max-w-full flex-col gap-6 p-8">
		<div class="flex size-14 items-center justify-center rounded-2xl bg-surface-strong text-dominant"><Icon icon={faPlug} class="size-6" /></div>
		<div class="flex flex-col gap-2">
			<h2>{$_("RECONNECT")}</h2>
			<p class="text-muted-foreground">{$_("RECONNECT_INFO")}</p>
		</div>
		<div class="flex justify-end"><Button onclick={connectUSB}>{$_("RECONNECT")}</Button></div>
	</div>
{:else}
	<div class="upload" class:failed>
		<!-- Edge to edge: the popup's rounded corners clip it. -->
		<div class="stage">
			<UploadRobot {scene} {cause} />
		</div>

		<div class="flex flex-col gap-6 px-8 pt-6 pb-8">
			<div class="flex flex-col gap-2" role={failed ? "alert" : "status"} aria-live={failed ? "assertive" : "polite"}>
				<h2>{$_(`UPLOAD_TITLE_${copyKey}`)}</h2>
				<p class="text-muted-foreground">{$_(`UPLOAD_HINT_${copyKey}`)}</p>
			</div>

			<ol class="steps" aria-label={$_("UPLOAD_STEPS")} style="--done: {Math.min(activeStep, STEPS.length - 1)}">
				{#each STEPS as step, index}
					{@const status = stepStatus(index)}
					<li class="step {status}" aria-current={status === "active" ? "step" : undefined}>
						<span class="dot" aria-hidden="true">
							{#if status === "done"}<Icon icon={faCheck} class="size-3" />
							{:else if status === "failed"}<Icon icon={faXmark} class="size-3" />
							{:else if status === "active"}<span class="pulse"></span>
							{:else}{index + 1}{/if}
						</span>
						<span class="label">{$_(step.label)}</span>
						<span class="sr-only">
							{status === "done" ? $_("STEP_DONE") : status === "failed" ? $_("STEP_FAILED") : status === "active" ? $_("STEP_ACTIVE") : ""}
						</span>
					</li>
				{/each}
			</ol>

			{#if failed && cause === "robot" && navigator.platform.startsWith("Linux")}
				{@const command = `curl ${new URL(`/fix-linux/${$_("COUNTRY_CODE")}.sh`, window.location.origin)} | bash`}
				<div class="flex flex-col gap-2">
					<div class="flex items-center gap-2 rounded-xl border border-line bg-surface py-1 pr-1 pl-4 scrollbar-track-transparent scrollbar-thumb-foreground">
						<code class="flex-1 overflow-x-auto text-[13px] whitespace-nowrap">{command}</code>
						<IconButton icon={faCopy} label={$_("COPY_COMMAND")} side="top" onclick={() => copy(command)} />
					</div>
					<p class="text-[13px] text-muted-foreground">{$_("FIX_LINUX_INFO")}</p>
				</div>
			{/if}

			{#if error && cause !== "offline"}
				<details class="details">
					<summary>{$_("SHOW_DETAILS")}</summary>
					<pre>{error}</pre>
				</details>
			{/if}

			{#if done}
				<div class="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
					{#if failed && cause === "robot" && navigator.platform.startsWith("Win")}
						<Button variant="link" onclick={() => { close(); downloadDrivers(); }}><Icon icon={faDownload} />{$_("DOWNLOAD_DRIVERS")}</Button>
					{:else}
						<span></span>
					{/if}
					<div class="flex gap-3">
						{#if failed}
							<Button variant="outline" onclick={close}>{$_("CLOSE")}</Button>
							<Button onclick={run}><Icon icon={faRotateRight} />{$_("TRY_AGAIN")}</Button>
						{:else}
							<Button onclick={close}>{$_("LEAVE_UPLOADING")}</Button>
						{/if}
					</div>
				</div>
			{/if}
		</div>
	</div>
{/if}

<style>
	.upload {
		min-width: 580px;
		width: 35vw;
		max-width: 100%;
	}
	.stage {
		padding: 32px 48px 16px;
		background: color-mix(in srgb, var(--dominant) 7%, var(--raised));
		border-bottom: 1px solid var(--line);
		display: flex;
		justify-content: center;
		transition: background-color 200ms ease-out;
	}
	.upload.failed .stage {
		background: color-mix(in srgb, var(--danger) 7%, var(--raised));
	}

	/* Stepper: dots on a rail that fills in green as steps finish. */
	.steps {
		position: relative;
		display: flex;
		flex-direction: column;
		gap: 12px;
	}
	.steps::before,
	.steps::after {
		content: "";
		position: absolute;
		left: 11px;
		top: 12px;
		width: 2px;
		border-radius: 1px;
	}
	.steps::before {
		bottom: 12px;
		background: var(--line);
	}
	/* Each row is 24px tall plus a 12px gap. */
	.steps::after {
		height: calc(var(--done) * 36px);
		background: var(--success);
		transition: height 300ms ease-out;
	}
	.step {
		position: relative;
		z-index: 1;
		display: flex;
		align-items: center;
		gap: 12px;
		min-height: 24px;
	}
	.dot {
		display: flex;
		align-items: center;
		justify-content: center;
		width: 24px;
		height: 24px;
		flex-shrink: 0;
		border-radius: 9999px;
		border: 2px solid var(--line);
		background: var(--raised);
		font-size: 12px;
		font-weight: 600;
		color: var(--muted-foreground);
		transition:
			background-color 200ms ease-out,
			border-color 200ms ease-out;
	}
	.step.done .dot {
		border-color: var(--success);
		background: var(--success);
		color: #fff;
	}
	.step.active .dot {
		border-color: var(--dominant);
	}
	.step.failed .dot {
		border-color: var(--danger);
		background: var(--danger);
		color: #fff;
	}
	.pulse {
		width: 8px;
		height: 8px;
		border-radius: 9999px;
		background: var(--dominant);
		animation: pulse 1s ease-in-out infinite alternate;
	}
	@keyframes pulse {
		to {
			transform: scale(0.5);
			opacity: 0.6;
		}
	}
	.label {
		color: var(--muted-foreground);
	}
	.step.done .label {
		color: var(--foreground);
	}
	.step.active .label,
	.step.failed .label {
		color: var(--foreground);
		font-weight: 600;
	}

	.details summary {
		cursor: pointer;
		font-size: 13px;
		font-weight: 600;
		color: var(--muted-foreground);
		border-radius: 8px;
	}
	.details pre {
		margin-top: 12px;
		padding: 12px 16px;
		max-height: 192px;
		overflow: auto;
		border-radius: 12px;
		border: 1px solid var(--line);
		background: var(--surface);
		font-family: ui-monospace, Menlo, Consolas, monospace;
		font-size: 12px;
		white-space: pre-wrap;
	}
	/* On short screens the robot shrinks so the title and buttons stay in view. */
	.stage :global(svg) {
		max-height: max(120px, 30vh);
	}
</style>
