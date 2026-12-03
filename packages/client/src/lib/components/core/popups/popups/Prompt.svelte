<script lang="ts">
import { faCircleExclamation } from "@fortawesome/free-solid-svg-icons";
import { getContext, onMount } from "svelte";
import { _ } from "svelte-i18n";
import DialogLayout from "$components/app/DialogLayout.svelte";
import { Button } from "$lib/components/ui/button/index.js";
import { Icon } from "$lib/components/ui/icon/index.js";
import { Input } from "$lib/components/ui/input/index.js";
import { Label } from "$lib/components/ui/label/index.js";
import type { PopupState } from "$state/popup.svelte";

interface Props {
	name: string;
	placeholder: string;
	confirm: string;
	value?: string;
	requireValue?: boolean;
}

let {
	name,
	placeholder,
	confirm,
	value = $bindable(""),
	requireValue = false,
}: Props = $props();
const popupState = getContext<PopupState>("state");

function cancel() {
	popupState.close(false);
}

let input = $state<HTMLInputElement | null>(null);
let error = $state(false);
let touched = $state(false);

onMount(() => input?.focus());

function validate() {
	error = requireValue && !value.trim();
	return !error;
}

function onsubmit(event: SubmitEvent) {
	event.preventDefault();
	touched = true;
	if (!validate()) {
		input?.focus();
		return;
	}
	popupState.close(value);
}
</script>

<form {onsubmit} novalidate>
	<DialogLayout title={$_(name)}>
		<div class="flex flex-col gap-2">
			<Label for="prompt-value" class="sr-only">{$_(placeholder)}</Label>
			<Input
				id="prompt-value"
				bind:ref={input}
				bind:value
				placeholder={$_(placeholder)}
				aria-invalid={error ? "true" : undefined}
				aria-describedby={error ? "prompt-error" : undefined}
				onblur={() => { if (touched) validate(); }}
				oninput={() => { if (error) validate(); }}
			/>
			{#if error}
				<p id="prompt-error" class="flex items-center gap-2 text-[13px] font-medium text-danger">
					<Icon icon={faCircleExclamation} class="size-3.5" />{$_("FIELD_REQUIRED")}
				</p>
			{/if}
		</div>
		{#snippet footer()}
			<Button variant="ghost" onclick={cancel}>{$_("CANCEL")}</Button>
			<Button type="submit">{$_(confirm)}</Button>
		{/snippet}
	</DialogLayout>
</form>
