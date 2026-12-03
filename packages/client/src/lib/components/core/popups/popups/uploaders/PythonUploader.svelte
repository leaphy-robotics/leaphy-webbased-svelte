<script lang="ts">
import { faPlug } from "@fortawesome/free-solid-svg-icons";
import { getContext, onMount } from "svelte";
import { _ } from "svelte-i18n";
import ProgressBar from "$components/app/ProgressBar.svelte";
import { getRobotState } from "$components/core/popups/popups/uploaders/animationMapping";
import StarlingRobot from "$components/core/popups/popups/uploaders/StarlingRobot.svelte";
import * as Alert from "$lib/components/ui/alert/index.js";
import { Button } from "$lib/components/ui/button/index.js";
import { Icon } from "$lib/components/ui/icon/index.js";
import type { PopupState } from "$state/popup.svelte.js";
import SerialState, { SUPPORTED_VENDOR_IDS } from "$state/serial.svelte";
import USBRequestState from "$state/upload.svelte";
import { isUserCancel } from "$state/utils";
import WorkspaceState from "$state/workspace.svelte";
import type MicroPythonIO from "../../../../../micropython";

interface Props {
	io: MicroPythonIO;
}
const popupState = getContext<PopupState>("state");
const { io }: Props = $props();
let progress = $state(0);
let currentState = $state("CONNECTING");
let error = $state<string | null>(null);
let done = $state(false);

class UploadError extends Error {
	constructor(
		public name: string,
		public description: string,
	) {
		super();
	}
}

async function upload(res: Record<string, string>) {
	try {
		await SerialState.withPort(async (port) => {
			await WorkspaceState.robot.programmer.upload(port, res);
		});
	} catch (e) {
		console.log(e);
		throw new UploadError("UPDATE_FAILED", e);
	}
}

onMount(async () => {
	try {
		const progress_step = 100 / 2;
		const installed = await io.enterREPLMode();
		progress += progress_step;

		if (!installed) {
			throw { name: "NOT_CONNECTED", description: "No REPL initiated." };
		}

		currentState = "INSTALLING_LIBRARIES";
		await io.packageManager.flashLibrary(
			"github:leaphy-robotics/leaphy-micropython/package.json",
		);
		progress += progress_step;

		popupState.close();
	} catch (e) {
		currentState = e?.name || "UPDATE_FAILED";
		error = e.message;
		throw e;
	}
});

const robotState = $derived(getRobotState(!!error, done, currentState));

function close() {
	popupState.close();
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

<div class="flex w-[480px] max-w-full flex-col gap-6 p-8">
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
				<h2 class={error ? "text-danger" : ""}>{$_(currentState)}</h2>
				{#if !(done || error)}<ProgressBar {progress} />{/if}
			</div>
		</div>
		{#if error}
			<Alert.Root variant="destructive" role="alert">
				<Alert.Description>
					<pre class="max-h-48 overflow-auto font-mono text-[12px] whitespace-pre-wrap text-foreground">{error}</pre>
				</Alert.Description>
			</Alert.Root>
		{/if}
		{#if done || error}
			<div class="flex justify-end"><Button onclick={close}>{$_("LEAVE_UPLOADING")}</Button></div>
		{/if}
	{/if}
</div>
