<script lang="ts">
import {
	faCircleExclamation,
	faPaperPlane,
	faWifi,
} from "@fortawesome/free-solid-svg-icons";
import * as Sentry from "@sentry/browser";
import { serialization } from "blockly";
import { getContext, onMount } from "svelte";
import { _ } from "svelte-i18n";
import { toast } from "svelte-sonner";
import DialogLayout from "$components/app/DialogLayout.svelte";
import * as Alert from "$lib/components/ui/alert/index.js";
import { Button } from "$lib/components/ui/button/index.js";
import { Checkbox } from "$lib/components/ui/checkbox/index.js";
import { Icon } from "$lib/components/ui/icon/index.js";
import { Input } from "$lib/components/ui/input/index.js";
import { Label } from "$lib/components/ui/label/index.js";
import { Textarea } from "$lib/components/ui/textarea/index.js";
import AppState from "$state/app.svelte";
import BlocklyState from "$state/blockly.svelte";
import type { PopupState } from "$state/popup.svelte";
import SerialState from "$state/serial.svelte";
import WorkspaceState, { Mode } from "$state/workspace.svelte";

let message = $state("");
let senderName = $state("");
let senderEmail = $state("");
let uploadLogs = $state(true);
let workspace = $state(true);

const popupState = getContext<PopupState>("state");

function cancel() {
	popupState.close(false);
}

async function save() {
	const workspaceContent =
		WorkspaceState.Mode === Mode.BLOCKS
			? JSON.stringify(serialization.workspaces.save(BlocklyState.workspace))
			: WorkspaceState.code;

	sending = true;
	sendFailed = false;
	try {
		const response = await fetch(
			`${import.meta.env.VITE_BACKEND_URL}/feedback`,
			{
				method: "POST",
				headers: {
					"Content-Type": "application/json",
				},
				body: JSON.stringify({
					name: senderName,
					email: senderEmail,
					message: message,
					robot: WorkspaceState.robot.id,
					board: SerialState.board?.id,
					libraries: AppState.libraries.installed.map(
						(library) => `${library[0]}@${library[1]}`,
					),
					uploadLogs: uploadLogs
						? WorkspaceState.uploadLog.join("\n")
						: undefined,
					sketch: workspace ? workspaceContent : undefined,
					platform: `${navigator.userAgentData?.platform || $_("UNKNOWN")}, ${navigator.userAgentData?.brands[0].brand || $_("UNKNOWN")} (${navigator.userAgentData?.brands[0].version || $_("UNKNOWN")}), ${"serial" in navigator ? $_("WEB_SERIAL_SUPPORTED") : $_("WEB_SERIAL_NOT_SUPPORTED")}`,
				}),
			},
		);
		if (!response.ok) throw new Error(`Feedback failed: ${response.status}`);
	} catch (e) {
		console.warn("Unable to send feedback", e);
		// Keep the form open so that the message isn't lost
		sendFailed = true;
		sending = false;
		return;
	}

	sending = false;
	toast.success($_("FEEDBACK_SENT"));
	popupState.close(message);
}

let sending = $state(false);
let sendFailed = $state(false);
let errors = $state<{ name?: string; email?: string; message?: string }>({});
let touched = $state<Record<string, boolean>>({});
let nameInput = $state<HTMLInputElement | null>(null);
let emailInput = $state<HTMLInputElement | null>(null);
let messageInput = $state<HTMLTextAreaElement | null>(null);

onMount(() => nameInput?.focus());

function validateField(field: "name" | "email" | "message") {
	const next = { ...errors };
	if (field === "name")
		next.name = senderName.trim() ? undefined : "FEEDBACK_NAME_REQUIRED";
	if (field === "email")
		next.email = /^[^\s@]+@[^\s@]+$/.test(senderEmail.trim())
			? undefined
			: "FEEDBACK_EMAIL_INVALID";
	if (field === "message")
		next.message = message.trim() ? undefined : "FEEDBACK_MESSAGE_REQUIRED";
	errors = next;
	return !next[field];
}

// Check a field when you leave it, but only once you've typed in it:
// tabbing past an empty field shouldn't shout at you.
let dirty = $state<Record<string, boolean>>({});
function onblur(field: "name" | "email" | "message") {
	if (!dirty[field] && !touched[field]) return;
	touched = { ...touched, [field]: true };
	validateField(field);
}

function onsubmit(event: SubmitEvent) {
	event.preventDefault();
	const results = (["name", "email", "message"] as const).map(validateField);
	touched = { name: true, email: true, message: true };
	const firstInvalid = [nameInput, emailInput, messageInput][
		results.indexOf(false)
	];
	if (firstInvalid) {
		firstInvalid.focus();
		return;
	}
	save();
}
</script>

{#snippet fieldError(id: string, key: string | undefined)}
	{#if key}
		<p {id} class="flex items-center gap-2 text-[13px] font-medium text-danger">
			<Icon icon={faCircleExclamation} class="size-3.5" />{$_(key)}
		</p>
	{/if}
{/snippet}

<form {onsubmit} novalidate>
	<DialogLayout title={$_("FEEDBACK")} description={$_("FEEDBACK_INTRODUCTION")} width="w-[560px]">
		{#if sendFailed}
			<Alert.Root variant="destructive" role="alert">
				<Icon icon={faWifi} />
				<Alert.Description>{$_("FEEDBACK_SEND_FAILED")}</Alert.Description>
			</Alert.Root>
		{/if}

		<div class="flex flex-col gap-6">
			<div class="grid grid-cols-2 gap-4">
				<div class="flex flex-col gap-2">
					<Label for="feedback-name">{$_("FEEDBACK_NAME_LABEL")}</Label>
					<Input id="feedback-name" bind:ref={nameInput} bind:value={senderName} autocomplete="name"
						aria-invalid={errors.name ? "true" : undefined} aria-describedby="feedback-name-error"
						onblur={() => onblur("name")} oninput={() => { dirty.name = true; if (touched.name) validateField("name"); }} />
					{@render fieldError("feedback-name-error", errors.name)}
				</div>
				<div class="flex flex-col gap-2">
					<Label for="feedback-email">{$_("FEEDBACK_EMAIL_LABEL")}</Label>
					<Input id="feedback-email" type="email" bind:ref={emailInput} bind:value={senderEmail} autocomplete="email"
						aria-invalid={errors.email ? "true" : undefined} aria-describedby="feedback-email-error"
						onblur={() => onblur("email")} oninput={() => { dirty.email = true; if (touched.email) validateField("email"); }} />
					{@render fieldError("feedback-email-error", errors.email)}
				</div>
			</div>

			<div class="flex flex-col gap-2">
				<Label for="feedback-message">{$_("FEEDBACK_MESSAGE_LABEL")}</Label>
				<Textarea id="feedback-message" rows={5} class="[field-sizing:fixed]" bind:ref={messageInput} bind:value={message}
					placeholder={$_("FEEDBACK_MESSAGE_PLACEHOLDER")}
					aria-invalid={errors.message ? "true" : undefined} aria-describedby="feedback-message-error"
					onblur={() => onblur("message")} oninput={() => { dirty.message = true; if (touched.message) validateField("message"); }} />
				{@render fieldError("feedback-message-error", errors.message)}
			</div>

			<fieldset class="flex flex-col gap-3">
				<legend class="mb-3 text-[15px] font-semibold">{$_("ATTACHMENTS")}</legend>
				<div class="flex flex-wrap gap-6">
					<div class="flex min-h-11 items-center gap-3">
						<Checkbox id="upload-logs" bind:checked={uploadLogs} />
						<Label for="upload-logs" class="font-medium">{$_("UPLOAD_LOGS")}</Label>
					</div>
					<div class="flex min-h-11 items-center gap-3">
						<Checkbox id="workspace" bind:checked={workspace} />
						<Label for="workspace" class="font-medium">{$_("WORKSPACE")}</Label>
					</div>
				</div>
				<p class="text-[13px] text-muted-foreground">{$_("FEEDBACK_INFO")}</p>
			</fieldset>
		</div>

		{#snippet footer()}
			<Button variant="ghost" onclick={cancel} disabled={sending}>{$_("CANCEL")}</Button>
			<Button type="submit" loading={sending}><Icon icon={faPaperPlane} />{$_("SEND")}</Button>
		{/snippet}
	</DialogLayout>
</form>
