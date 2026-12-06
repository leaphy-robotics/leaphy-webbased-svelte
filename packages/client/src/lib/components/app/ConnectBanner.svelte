<script lang="ts">
/**
 * The shared "not connected" row: a quiet grey band with what is wrong and one
 * small button to fix it. Use it at the top of a window that needs a robot.
 */
import { faPlug } from "@fortawesome/free-solid-svg-icons";
import { _ } from "svelte-i18n";
import { Button } from "$lib/components/ui/button/index.js";
import { Icon } from "$lib/components/ui/icon/index.js";

interface Props {
	onconnect: () => void | Promise<void>;
	title?: string;
	description?: string;
	label?: string;
}
const { onconnect, title, description, label }: Props = $props();

let pending = $state(false);
async function connect() {
	if (pending) return;
	pending = true;
	try {
		await onconnect();
	} finally {
		pending = false;
	}
}
</script>

<div class="flex items-center gap-4 border-b border-line bg-surface px-4 py-3" role="status">
	<span class="flex size-10 shrink-0 items-center justify-center rounded-xl bg-surface-strong text-dominant" aria-hidden="true">
		<Icon icon={faPlug} class="size-5" />
	</span>
	<div class="min-w-0 flex-1">
		<div class="font-semibold">{title ?? $_("NOT_CONNECTED")}</div>
		<div class="text-[13px] text-muted-foreground">{description ?? $_("NOT_CONNECTED_DESC")}</div>
	</div>
	<Button size="sm" loading={pending} onclick={connect}>{label ?? $_("CONNECT_ROBOT")}</Button>
</div>
