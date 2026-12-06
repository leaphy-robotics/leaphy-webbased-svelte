<script lang="ts">
import { getContext } from "svelte";
import { _ } from "svelte-i18n";
import DialogLayout from "$components/app/DialogLayout.svelte";
import KeyboardAnimation from "$components/app/KeyboardAnimation.svelte";
import { Button } from "$lib/components/ui/button/index.js";
import BluetoothState from "$state/bluetooth.svelte";
import type { PopupState } from "$state/popup.svelte";

let pressed = $state(new Set<string>());

function onKeyDown(ev: KeyboardEvent) {
	if (pressed.has(ev.code)) return;
	pressed = new Set([...pressed, ev.code]);

	ev.stopImmediatePropagation();
	BluetoothState.press(ev.code);
}

function onKeyUp(ev: KeyboardEvent) {
	if (!pressed.has(ev.code)) return;
	pressed = new Set([...pressed].filter((code) => code !== ev.code));

	ev.stopImmediatePropagation();
	BluetoothState.release(ev.code);
}

const popupState = getContext<PopupState>("state");
function close() {
	popupState.close();
}
</script>

<svelte:body onkeyup={onKeyUp} onkeydown={onKeyDown} />

<DialogLayout title={$_("BLUETOOTH_CONTROL")} description={$_("BLUETOOTH_CONTROL_DESCRIPTION")} width="w-[720px]">
	<div class="flex justify-center rounded-2xl bg-surface p-6">
		<KeyboardAnimation pressedKeys={pressed} />
	</div>
	{#snippet footer()}
		<Button onclick={close}>{$_("CLOSE")}</Button>
	{/snippet}
</DialogLayout>
