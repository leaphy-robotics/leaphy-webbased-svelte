<script lang="ts">
import {
	faChartLine,
	faClock,
	faDownload,
	faList,
	faPaperPlane,
	faPlug,
	faTerminal,
	faTrash,
} from "@fortawesome/free-solid-svg-icons";
import { format } from "date-fns";
import { tick } from "svelte";
import { _ } from "svelte-i18n";
import Chart from "$components/app/Chart.svelte";
import IconButton from "$components/app/IconButton.svelte";
import SensorState from "$components/core/popups/popups/debugger/SensorState.svelte";
import ErrorPopup from "$components/core/popups/popups/Error.svelte";
import { Button } from "$lib/components/ui/button/index.js";
import * as Empty from "$lib/components/ui/empty/index.js";
import { Icon } from "$lib/components/ui/icon/index.js";
import { Input } from "$lib/components/ui/input/index.js";
import PopupsState from "$state/popup.svelte";
import SerialState, { Prompt } from "$state/serial.svelte";
import { track } from "$state/utils";
import Windowed from "../Windowed.svelte";

const Mode = {
	TEXT: 0,
	CHART: 1,
};

let mode = $state(Mode.TEXT);
let input = $state<HTMLInputElement | null>(null);

let element = $state<HTMLDivElement>();
function formatDate(date: Date) {
	return `${date.getHours()}:${String(date.getMinutes()).padStart(2, "0")}:${String(date.getSeconds()).padStart(2, "0")}:${String(date.getMilliseconds()).padStart(3, "0")}`;
}

$effect(() => {
	track(SerialState.log.log);

	if (!element) return;

	tick().then(() =>
		element.scroll({ top: element.scrollHeight, behavior: "smooth" }),
	);
});

let value = $state("");
function send(event: SubmitEvent) {
	event.preventDefault();
	try {
		SerialState.log.write(`${value}\n`);
	} catch {
		PopupsState.open({
			component: ErrorPopup,
			data: {
				title: "ROBOT_RESERVED",
				message: "ROBOT_RESERVED_MESSAGE",
			},
			allowInteraction: false,
		});
	}

	value = "";
}

function download() {
	const data: string[][] = [["date", "time", "data"]];

	for (const item of SerialState.log.log) {
		data.push([
			item.date.toLocaleDateString("nl-NL"),
			item.date.toLocaleTimeString("nl-NL"),
			item.content,
		]);
	}

	const content = data.map((e) => e.join(",")).join("\n");
	const url = URL.createObjectURL(new Blob([content], { type: "text/plain" }));
	const link = document.createElement("a");
	link.href = url;
	link.download = "serial_monitor_export.csv";
	link.click();
	URL.revokeObjectURL(url);
	link.remove();
}

async function connect() {
	await SerialState.connectWithFeedback(Prompt.MAYBE);
}

function switchMode() {
	if (mode === Mode.CHART) mode = Mode.TEXT;
	else mode = Mode.CHART;
}

function insertDate() {
	value += format(new Date(), "yyMMddiHHmmss");
	if (input) input.focus();
}
</script>

<Windowed title={$_("SERIAL_OUTPUT")}>
	{#snippet actions()}
		<IconButton icon={faList} label={$_("SERIAL_TEXT_VIEW")} active={mode === Mode.TEXT} aria-pressed={mode === Mode.TEXT} onclick={() => (mode = Mode.TEXT)} />
		<IconButton icon={faChartLine} label={$_("SERIAL_CHART_VIEW")} active={mode === Mode.CHART} aria-pressed={mode === Mode.CHART} onclick={() => (mode = Mode.CHART)} />
		<span class="mx-1 h-6 w-px bg-line" aria-hidden="true"></span>
		<IconButton icon={faDownload} label={$_("SERIAL_DOWNLOAD")} onclick={download} />
		<IconButton icon={faTrash} label={$_("SERIAL_CLEAR")} onclick={SerialState.log.clear.bind(SerialState.log)} />
	{/snippet}

	<div class="flex w-[800px] flex-col">
		{#if !SerialState.port}
			<div class="flex items-center gap-4 border-b border-line bg-surface px-4 py-3" role="status">
				<span class="flex size-10 items-center justify-center rounded-xl bg-surface-strong text-dominant"><Icon icon={faPlug} class="size-5" /></span>
				<div class="flex-1">
					<div class="font-semibold">{$_("NOT_CONNECTED")}</div>
					<div class="text-[13px] text-muted-foreground">{$_("NOT_CONNECTED_DESC")}</div>
				</div>
				<Button size="sm" onclick={connect}>{$_("CONNECT_ROBOT")}</Button>
			</div>
		{/if}
		<SensorState />
		{#if mode === Mode.TEXT}
			<div class="h-[30vh] min-h-48 overflow-y-auto" bind:this={element} aria-live="polite">
				{#if SerialState.log.log.length === 0}
					<Empty.Root class="h-full">
						<Empty.Header>
							<Empty.Media variant="icon"><Icon icon={faTerminal} /></Empty.Media>
							<Empty.Description>{$_("SERIAL_EMPTY")}</Empty.Description>
						</Empty.Header>
					</Empty.Root>
				{:else}
					<ol class="py-2 font-mono text-[13px] leading-relaxed">
						{#each SerialState.log.log as item (item.id)}
							<li class="flex gap-4 px-4 py-0.5 hover:bg-surface">
								<span class="shrink-0 tabular-nums text-muted-foreground">{formatDate(item.date)}</span>
								<span class="break-all">{item.content}</span>
							</li>
						{/each}
					</ol>
				{/if}
			</div>
		{:else if mode === Mode.CHART}
			<Chart />
		{/if}
		{#if SerialState.port}
			<form onsubmit={send} class="flex items-center gap-2 border-t border-line p-3">
				<IconButton icon={faClock} label={$_("INSERT_TIMESTAMP")} side="top" variant="outline" onclick={insertDate} />
				<Input bind:ref={input} bind:value placeholder={$_("SERIAL_PROMPT_PLACEHOLDER")} aria-label={$_("SERIAL_PROMPT_PLACEHOLDER")} class="flex-1" />
				<Button type="submit" disabled={!value}><Icon icon={faPaperPlane} />{$_("SEND")}</Button>
			</form>
		{/if}
	</div>
</Windowed>
