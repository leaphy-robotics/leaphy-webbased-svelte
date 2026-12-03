<script lang="ts">
import { faTerminal } from "@fortawesome/free-solid-svg-icons";
import { _ } from "svelte-i18n";
import * as Empty from "$lib/components/ui/empty/index.js";
import { Icon } from "$lib/components/ui/icon/index.js";
import { SUPPORTED_VENDOR_IDS } from "$state/serial.svelte";
import WorkspaceState from "$state/workspace.svelte";
import Windowed from "../Windowed.svelte";
</script>

<Windowed title={$_("UPLOAD_OUTPUT")}>
	<div class="flex h-[620px] w-[520px] flex-col">
		<div class="min-h-0 flex-1 overflow-y-auto">
			{#if WorkspaceState.uploadLog.length === 0}
				<Empty.Root class="h-full">
					<Empty.Header>
						<Empty.Media variant="icon"><Icon icon={faTerminal} /></Empty.Media>
						<Empty.Description>{$_("UPLOAD_LOG_EMPTY")}</Empty.Description>
					</Empty.Header>
				</Empty.Root>
			{:else}
				<ol class="divide-y divide-line font-mono text-[13px] leading-relaxed">
					{#each WorkspaceState.uploadLog as item}
						<li class="px-4 py-2 break-words">{item}</li>
					{/each}
				</ol>
			{/if}
		</div>
		<section class="border-t border-line bg-surface px-4 py-4">
			<h3 class="mb-3 text-[15px]">{$_("DEVICE_INFORMATION")}</h3>
			<dl class="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-[13px]">
				<dt class="text-muted-foreground">Platform</dt>
				<dd>{navigator["userAgentData"]?.platform || $_("UNKNOWN")}</dd>
				<dt class="text-muted-foreground">Browser</dt>
				<dd>{navigator["userAgentData"]?.brands[0].brand || $_("UNKNOWN")} ({navigator["userAgentData"]?.brands[0].version || $_("UNKNOWN")})</dd>
				<dt class="text-muted-foreground">Vendor IDs</dt>
				<dd class="font-mono">{SUPPORTED_VENDOR_IDS.map((e) => `0x${e.toString(16)}`).join(", ")}</dd>
				<dt class="text-muted-foreground">Web Serial</dt>
				<dd>{"serial" in navigator ? $_("WEB_SERIAL_SUPPORTED") : $_("WEB_SERIAL_NOT_SUPPORTED")}</dd>
			</dl>
		</section>
	</div>
</Windowed>
