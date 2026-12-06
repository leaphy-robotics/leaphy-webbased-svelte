<script lang="ts">
import { faPlug } from "@fortawesome/free-solid-svg-icons";
import { getContext, onMount } from "svelte";
import { _ } from "svelte-i18n";
import UploadRobot, {
	type UploadScene,
} from "$components/core/popups/popups/uploaders/UploadRobot.svelte";
import { Button } from "$lib/components/ui/button/index.js";
import { Icon } from "$lib/components/ui/icon/index.js";
import { Progress } from "$lib/components/ui/progress/index.js";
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

const scene = $derived<UploadScene>(
	error
		? "error"
		: done
			? "done"
			: currentState === "INSTALLING_LIBRARIES"
				? "uploading"
				: "connecting",
);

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
	<div class="w-[480px] max-w-full">
		<div class="stage" class:failed={!!error}>
			<UploadRobot {scene} />
		</div>
		<div class="flex flex-col gap-6 px-8 pt-6 pb-8">
			<div class="flex flex-col gap-3" role={error ? "alert" : "status"} aria-live={error ? "assertive" : "polite"}>
				<h2>{$_(currentState)}</h2>
				{#if !(done || error)}<Progress value={progress} aria-label={$_(currentState)} />{/if}
			</div>
			{#if error}
				<pre class="max-h-48 overflow-auto rounded-xl border border-line bg-surface px-4 py-3 font-mono text-[13px] whitespace-pre-wrap">{error}</pre>
			{/if}
			{#if done || error}
				<div class="flex justify-end"><Button onclick={close}>{$_("LEAVE_UPLOADING")}</Button></div>
			{/if}
		</div>
	</div>
{/if}

<style>
	.stage {
		padding: 32px 48px 16px;
		background: color-mix(in srgb, var(--dominant) 7%, var(--raised));
		border-bottom: 1px solid var(--line);
		display: flex;
		justify-content: center;
	}
	.stage.failed {
		background: color-mix(in srgb, var(--danger) 7%, var(--raised));
	}
	/* On short screens the robot shrinks so the title and buttons stay in view. */
	.stage :global(svg) {
		max-height: max(120px, 30vh);
	}
</style>
