<script lang="ts">
import { faBluetooth } from "@fortawesome/free-brands-svg-icons";
import { faRotateRight, faTrash } from "@fortawesome/free-solid-svg-icons";
import { ml } from "@leaphy-robotics/leaphy-blocks/src/categories/ml";
import { _ } from "svelte-i18n";
import ConnectBanner from "$components/app/ConnectBanner.svelte";
import IconButton from "$components/app/IconButton.svelte";
import Locked from "$components/app/Locked.svelte";
import StatusBanner from "$components/app/StatusBanner.svelte";
import AssignKey from "$components/workspace/ml/AssignKey.svelte";
import StepIntro from "$components/workspace/ml/StepIntro.svelte";
import { Button } from "$lib/components/ui/button/index.js";
import { Icon } from "$lib/components/ui/icon/index.js";
import { Label } from "$lib/components/ui/label/index.js";
import { Switch } from "$lib/components/ui/switch/index.js";
import MLState, { MIN_SAMPLES_PER_CLASS } from "$state/ml.svelte";

const hasKeys = $derived(MLState.classes.some((classData) => !!classData.key));

function count(index: number, classId: string) {
	return (
		(MLState.available[index] ?? 0) + (MLState.sessionCounts[classId] ?? 0)
	);
}
</script>

<div class="flex flex-col gap-8">
	<StepIntro title={$_("ML_COLLECT_TITLE")} description={$_("ML_COLLECT_DESC")} />

	{#if MLState.connectionState === "connecting"}
		<StatusBanner kind="loading" title={$_("ML_CONNECTING")} message={$_("ML_CONNECTING_DESC")} />
	{:else if MLState.connectionState === "lost"}
		<StatusBanner kind="warning" title={$_("ML_CONNECTION_LOST")} message={$_("ML_CONNECTION_LOST_DESC")}>
			{#snippet actions()}
				<Button variant="outline" size="sm" onclick={() => MLState.connect()}><Icon icon={faBluetooth} />{$_("ML_RECONNECT")}</Button>
			{/snippet}
		</StatusBanner>
	{:else if MLState.connectionState === "error"}
		<StatusBanner kind="error" title={$_("ML_CONNECTION_FAILED")} message={MLState.connectionError ? $_(MLState.connectionError) : undefined}>
			{#snippet actions()}
				<Button variant="outline" size="sm" onclick={() => MLState.connect()}><Icon icon={faRotateRight} />{$_("TRY_AGAIN")}</Button>
			{/snippet}
		</StatusBanner>
	{:else if MLState.connectionState === "disconnected"}
		<!-- The banner is a full-width band; inside this card it gets its own frame -->
		<div class="overflow-hidden rounded-2xl border border-line *:border-b-0">
			<ConnectBanner
				title={$_("ML_NOT_CONNECTED")}
				description={$_("ML_NOT_CONNECTED_DESC")}
				label={$_("ML_CONNECT")}
				onconnect={() => MLState.connect()}
			/>
		</div>
	{:else}
		<StatusBanner kind="success" compact title={$_("ML_CONNECTED")} />
	{/if}

	<Locked locked={!MLState.connected} reason={$_("ML_LOCKED_NOT_CONNECTED")}>
		<div class="flex flex-col gap-6">
			<section class="flex flex-col gap-3 text-left">
				<div class="flex flex-col">
					<h2 class="m-0 text-[18px]">{$_("ML_YOUR_CLASSES")}</h2>
					<span class="text-sm text-muted-foreground">{$_("ML_YOUR_CLASSES_DESC")}</span>
				</div>
				<div class="flex flex-col overflow-hidden rounded-2xl border border-line bg-surface">
					{#each MLState.classes as classData, index (classData.id)}
						{@const examples = count(index, classData.id)}
						<div class="grid grid-cols-[minmax(0,1fr)_auto_minmax(120px,200px)] items-center gap-4 border-b border-line px-4 py-2 last:border-b-0
							{MLState.classification === classData.id ? 'bg-[color-mix(in_srgb,var(--dominant)_10%,var(--raised))]' : ''}">
							<div class="truncate font-bold">{classData.name}</div>
							<AssignKey {classData} />
							<div class="flex flex-col gap-1">
								<span class="text-right text-sm tabular-nums text-muted-foreground">{$_("ML_EXAMPLES", { values: { count: examples } })}</span>
								<div class="h-2 overflow-hidden rounded-full bg-surface-strong">
									<div class="h-full rounded-full transition-[width] {examples >= MIN_SAMPLES_PER_CLASS ? 'bg-success' : 'bg-dominant'}" style:width={`${Math.min(100, (examples / MIN_SAMPLES_PER_CLASS) * 100)}%`}></div>
								</div>
							</div>
						</div>
					{/each}
				</div>
			</section>

			<section class="flex flex-col gap-3 text-left">
				<div class="flex items-center gap-6 rounded-2xl border border-line bg-surface p-6">
					<button
						onclick={() => MLState.learn()}
						disabled={!hasKeys && !MLState.learning}
						class="record {MLState.learning ? 'recording' : ''} disabled:cursor-not-allowed disabled:opacity-50"
						aria-label={MLState.learning ? $_("ML_STOP_RECORDING") : $_("ML_RECORD")}
					></button>
					<div class="flex min-w-0 flex-1 flex-col gap-1" aria-live="polite">
						<div class="text-[17px] font-semibold">
							{#if !MLState.learning}
								{$_("ML_RECORD")}
							{:else if MLState.classification}
								{$_("ML_RECORDING_FOR", { values: { target: ml.classes.getItem(MLState.classification).name } })}
							{:else}
								<span class="inline-flex items-center gap-2"><span class="rec-dot"></span>{$_("ML_RECORDING")}</span>
							{/if}
						</div>
						<div class="text-sm text-muted-foreground">
							{#if !hasKeys}
								{$_("ML_RECORD_NEEDS_KEYS")}
							{:else if MLState.learning}
								{$_("ML_RECORDING_HINT")}
							{:else}
								{$_("ML_RECORD_HINT")}
							{/if}
						</div>
					</div>
				</div>
				{#if MLState.recordingNotice && !MLState.learning}
					<StatusBanner
						compact
						kind={MLState.recordingNotice.key === "ML_NOTHING_RECORDED" ? "warning" : "success"}
						title={$_(MLState.recordingNotice.key, { values: MLState.recordingNotice.values })}
					/>
				{/if}
				<div class="flex flex-col gap-1">
					<div class="flex min-h-11 items-center gap-3">
						<Switch id="ml-manual" bind:checked={MLState.manual} aria-describedby="ml-manual-hint" />
						<Label for="ml-manual" class="font-medium">{$_("ML_MANUAL")}</Label>
					</div>
					<span id="ml-manual-hint" class="text-sm text-muted-foreground">{$_("ML_MANUAL_HINT")}</span>
				</div>
			</section>

			{#if MLState.datasets.length > 0}
				<section class="flex flex-col gap-3 text-left">
					<h2 class="m-0 text-[18px]">{$_("ML_RECORDINGS")}</h2>
					<div class="flex flex-col overflow-hidden rounded-2xl border border-line bg-surface">
						{#each MLState.datasets.toReversed() as dataset (dataset.id)}
							<div class="flex items-center justify-between gap-4 border-b border-line px-4 py-2 last:border-b-0">
								<div>{$_("ML_RECORDING_ITEM", { values: { date: dataset.date.toLocaleString(), count: dataset.data.length } })}</div>
								<IconButton
									icon={faTrash}
									label={$_("ML_DELETE_RECORDING")}
									class="text-danger"
									onclick={() => ml.datasets.deleteItem(dataset.id)}
								/>
							</div>
						{/each}
					</div>
				</section>
			{/if}
		</div>
	</Locked>
</div>

<style>
	/* The record key: big, red and pressable, so it's the obvious thing to press. */
	.record {
		--size: 64px;
		position: relative;
		flex-shrink: 0;
		width: var(--size);
		height: var(--size);
		border-radius: 9999px;
		border: 2px solid var(--key-edge);
		background: var(--raised);
		box-shadow: 0 var(--key-depth-lg) 0 0 var(--key-edge);
		cursor: pointer;
		transition:
			transform 150ms ease-out,
			box-shadow 150ms ease-out;
	}
	.record:hover:not(:disabled) {
		transform: translateY(calc(var(--key-lift) * -1));
		box-shadow: 0 calc(var(--key-depth-lg) + var(--key-lift)) 0 0 var(--key-edge);
	}
	.record:active:not(:disabled) {
		transform: translateY(var(--key-depth-lg));
		box-shadow: none;
	}
	.record:focus-visible {
		outline: 3px solid var(--ring);
		outline-offset: 3px;
	}
	.record:before {
		content: "";
		position: absolute;
		top: 50%;
		left: 50%;
		transform: translate(-50%, -50%);
		width: 36px;
		height: 36px;
		border-radius: 50%;
		background: var(--danger);
		transition:
			width 200ms ease-out,
			height 200ms ease-out,
			border-radius 200ms ease-out;
	}
	.record.recording:before {
		width: 22px;
		height: 22px;
		border-radius: 6px;
	}
	.rec-dot {
		width: 12px;
		height: 12px;
		border-radius: 50%;
		background: var(--danger);
		animation: pulse 1s ease-in-out infinite;
	}
	@keyframes pulse {
		50% {
			opacity: 0.2;
		}
	}
</style>
