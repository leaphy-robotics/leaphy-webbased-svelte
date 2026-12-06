<script lang="ts">
import {
	faChevronDown,
	faCircleStop,
	faEarListen,
	faGear,
	faMicrophone,
	faPlay,
	faPlus,
	faRotateRight,
	faTrash,
	faXmark,
} from "@fortawesome/free-solid-svg-icons";
import { onDestroy, onMount, tick } from "svelte";
import { _ } from "svelte-i18n";
import ConnectBanner from "$components/app/ConnectBanner.svelte";
import IconButton from "$components/app/IconButton.svelte";
import LineChart from "$components/app/LineChart.svelte";
import Locked from "$components/app/Locked.svelte";
import StatusBanner from "$components/app/StatusBanner.svelte";
import StepNumber from "$components/app/StepNumber.svelte";
import TipCard from "$components/app/TipCard.svelte";
import Windowed from "$components/core/popups/Windowed.svelte";
import { Button } from "$lib/components/ui/button/index.js";
import * as Collapsible from "$lib/components/ui/collapsible/index.js";
import * as Field from "$lib/components/ui/field/index.js";
import { Icon } from "$lib/components/ui/icon/index.js";
import { Input } from "$lib/components/ui/input/index.js";
import { Label } from "$lib/components/ui/label/index.js";
import { Progress } from "$lib/components/ui/progress/index.js";
import { Switch } from "$lib/components/ui/switch/index.js";
import SerialState, { Prompt } from "$state/serial.svelte";
import TeachableMachineState, {
	type TeachableClass,
} from "$state/teachableMachine.svelte";
import RecordingProgress from "./RecordingProgress.svelte";
import Spectrogram from "./Spectrogram.svelte";

let workflow = $state<HTMLDivElement>();
let recordPaths = $state<{ id: string; d: string }[]>([]);
let trainPath = $state("");
let advanced = $state(false);
let batchSettingsClassId = $state<string | null>(null);
let batchCounts = $state<Record<string, number>>(
	Object.fromEntries(
		TeachableMachineState.classes.map((item) => [
			item.id,
			suggestedBatch(item),
		]),
	),
);

const lastLoss = $derived(
	TeachableMachineState.lossHistory[
		TeachableMachineState.lossHistory.length - 1
	],
);

const recorded = $derived(
	TeachableMachineState.classes.every(
		(item) => item.samples.length >= TeachableMachineState.minimumSamples(item),
	),
);

// One primary button at a time: it follows the next thing to do
const primaryAction = $derived.by(() => {
	const needsSamples = TeachableMachineState.classes.find(
		(item) => item.samples.length < TeachableMachineState.minimumSamples(item),
	);
	if (needsSamples) return needsSamples.id;
	return TeachableMachineState.model ? "test" : "train";
});

const deviceMessages = {
	connecting: [
		"TEACHABLE_MACHINE_STATUS_PROBING",
		"TEACHABLE_MACHINE_STATUS_PROBING_DESC",
	],
	probing: [
		"TEACHABLE_MACHINE_STATUS_PROBING",
		"TEACHABLE_MACHINE_STATUS_PROBING_DESC",
	],
	flashing: [
		"TEACHABLE_MACHINE_STATUS_FLASHING",
		"TEACHABLE_MACHINE_STATUS_FLASHING_DESC",
	],
	reconnecting: [
		"TEACHABLE_MACHINE_STATUS_RECONNECTING",
		"TEACHABLE_MACHINE_STATUS_RECONNECTING_DESC",
	],
};

function suggestedBatch(item: TeachableClass): number {
	return Math.max(
		1,
		Math.min(
			12,
			TeachableMachineState.minimumSamples(item) - item.samples.length,
		),
	);
}

function record(item: TeachableClass): void {
	void TeachableMachineState.record(
		item.id,
		Math.max(1, Math.min(12, Number(batchCounts[item.id]) || 1)),
	);
}

function addClass(): void {
	TeachableMachineState.addClass();
	const item = TeachableMachineState.classes.find(
		(candidate) => !(candidate.id in batchCounts),
	);
	if (item) batchCounts[item.id] = suggestedBatch(item);
}

function toggleBatchSettings(classId: string): void {
	batchSettingsClassId = batchSettingsClassId === classId ? null : classId;
}

async function connect(): Promise<void> {
	if (
		!SerialState.port &&
		!(await SerialState.connectWithFeedback(Prompt.MAYBE))
	)
		return;
	await TeachableMachineState.connectDevice();
}

function updateConnections(): void {
	if (!workflow) return;
	const root = workflow.getBoundingClientRect();
	const train = workflow.querySelector<HTMLElement>("[data-stage='train']");
	const test = workflow.querySelector<HTMLElement>("[data-stage='test']");
	if (!train || !test) return;
	const trainRect = train.getBoundingClientRect();
	const testRect = test.getBoundingClientRect();
	const trainX = trainRect.left - root.left;
	const trainY = trainRect.top - root.top + trainRect.height / 2;

	recordPaths = TeachableMachineState.classes.flatMap((item) => {
		const element = workflow.querySelector<HTMLElement>(
			`[data-class-id="${CSS.escape(item.id)}"]`,
		);
		if (!element) return [];
		const rect = element.getBoundingClientRect();
		const startX = rect.right - root.left;
		const startY = rect.top - root.top + rect.height / 2;
		const distance = Math.max(40, trainX - startX);
		return [
			{
				id: item.id,
				d: `M ${startX} ${startY} C ${startX + distance * 0.55} ${startY}, ${trainX - distance * 0.55} ${trainY}, ${trainX} ${trainY}`,
			},
		];
	});

	const startX = trainRect.right - root.left;
	const endX = testRect.left - root.left;
	const endY = testRect.top - root.top + testRect.height / 2;
	const distance = Math.max(40, endX - startX);
	trainPath = `M ${startX} ${trainY} C ${startX + distance * 0.55} ${trainY}, ${endX - distance * 0.55} ${endY}, ${endX} ${endY}`;
}

onMount(() => {
	TeachableMachineState.localizeDefaultClasses();
	for (const item of TeachableMachineState.classes) {
		batchCounts[item.id] ??= suggestedBatch(item);
	}
	if (SerialState.port) void TeachableMachineState.connectDevice();
});

$effect(() => {
	const element = workflow;
	if (!element) return;

	const observer = new ResizeObserver(updateConnections);
	const scroller = element.querySelector("[data-class-list]");
	observer.observe(element);
	scroller?.addEventListener("scroll", updateConnections);
	void tick().then(updateConnections);

	return () => {
		observer.disconnect();
		scroller?.removeEventListener("scroll", updateConnections);
	};
});

$effect(() => {
	const layout = TeachableMachineState.classes
		.map((item) => `${item.id}:${item.samples.length}`)
		.join("|");
	for (const item of TeachableMachineState.classes) {
		batchCounts[item.id] ??= suggestedBatch(item);
	}
	advanced;
	void layout;
	void tick().then(updateConnections);
});

onDestroy(() => {
	void TeachableMachineState.disposeDevice();
});
</script>

<Windowed
	title={$_("TEACHABLE_MACHINE_TITLE")}
	onclose={() => TeachableMachineState.disposeDevice()}
>
	<div class="relative flex h-[min(820px,90vh)] w-[min(1480px,96vw)] flex-col overflow-auto bg-background text-foreground">
		{#if !TeachableMachineState.deviceBusy && !TeachableMachineState.connected && !TeachableMachineState.deviceError}
			<ConnectBanner
				title={$_("TEACHABLE_MACHINE_CONNECT_TITLE")}
				description={$_("TEACHABLE_MACHINE_NOT_CONNECTED_DESC")}
				label={$_("CHOOSE_ROBOT")}
				onconnect={connect}
			/>
		{/if}
		<div class="flex flex-col gap-3 px-8 pt-6 empty:hidden">
			{#if TeachableMachineState.loadError}
				<StatusBanner compact kind="warning" title={$_("TEACHABLE_MACHINE_LOAD_FAILED")} />
			{/if}
			{#if TeachableMachineState.deviceError}
				<StatusBanner kind="error" title={TeachableMachineState.deviceError}>
					{#snippet actions()}
						{#if !TeachableMachineState.connected}
							<Button variant="outline" size="sm" loading={TeachableMachineState.deviceBusy} onclick={connect}><Icon icon={faRotateRight} />{$_("TRY_AGAIN")}</Button>
						{:else}
							<Button variant="outline" size="sm" onclick={() => TeachableMachineState.deviceError = null}><Icon icon={faXmark} />{$_("CLOSE")}</Button>
						{/if}
					{/snippet}
				</StatusBanner>
			{/if}
			{#if TeachableMachineState.deviceBusy}
				{@const [title, message] = deviceMessages[TeachableMachineState.deviceStatus]}
				<StatusBanner kind="loading" title={$_(title)} message={$_(message)} />
			{:else if TeachableMachineState.connected}
				<StatusBanner
					kind={TeachableMachineState.recordingClassId || TeachableMachineState.training ? "loading" : "info"}
					title={$_("TEACHABLE_MACHINE_NEXT_STEP")}
					message={$_(TeachableMachineState.nextStep.key, { values: TeachableMachineState.nextStep.values })}
				/>
			{/if}
		</div>

		<div
			class="relative isolate grid min-h-0 flex-1 grid-cols-[minmax(320px,1.15fr)_minmax(300px,.9fr)_minmax(280px,.8fr)] grid-rows-[minmax(0,1fr)] items-center gap-[clamp(32px,4vw,64px)] overflow-hidden px-8 py-6 max-[1050px]:min-w-[1000px]"
			bind:this={workflow}
		>
			<svg class="pointer-events-none absolute inset-0 -z-10 size-full overflow-visible" aria-hidden="true">
				{#each recordPaths as path (path.id)}
					<path class="fill-none stroke-[color:var(--key-edge)] stroke-[3] [stroke-dasharray:2_8]" stroke-linecap="round" d={path.d}></path>
				{/each}
				{#if trainPath}
					<path class="fill-none stroke-[color:var(--key-edge)] stroke-[3] [stroke-dasharray:2_8]" stroke-linecap="round" d={trainPath}></path>
				{/if}
			</svg>

			<section class="relative z-10 flex max-h-full min-h-0 min-w-0 flex-col items-stretch gap-4 overflow-hidden rounded-3xl border border-line bg-raised p-6">
				<div class="flex items-center gap-3">
					<StepNumber number={1} state={recorded ? "done" : "active"} />
					<div><h2 class="m-0 text-[20px]">{$_("TEACHABLE_MACHINE_RECORD_TITLE")}</h2><p class="mt-1 text-[13px] text-muted-foreground">{$_("TEACHABLE_MACHINE_RECORD_DESC")}</p></div>
				</div>

				<TipCard title={$_("TEACHABLE_MACHINE_TIP_RECORD_TITLE")} text={$_("TEACHABLE_MACHINE_TIP_RECORD_TEXT")} />

				<div class="flex min-h-0 flex-1 flex-col gap-3 overflow-auto p-0.5 pr-2" data-class-list>
					{#each TeachableMachineState.classes as item (item.id)}
						<article
							class="flex shrink-0 flex-col items-start gap-3 rounded-2xl border bg-surface p-4 {item.isBackground ? 'border-dominant' : 'border-line'}"
							data-class-id={item.id}
						>
							<div class="flex w-full items-center gap-2">
								<div class="min-w-0 flex-1 font-bold">
								{#if item.isBackground}
									<div class="flex h-9 items-center">{item.name}</div>
								{:else}
									<Input
										class="h-9"
										aria-label={$_("TEACHABLE_MACHINE_CLASS_NAME")}
										bind:value={() => item.name, (name) => TeachableMachineState.renameClass(item.id, String(name))}
									/>
								{/if}
								</div>
								{#if item.isBackground}
									<span class="rounded-full bg-[color-mix(in_srgb,var(--dominant)_12%,var(--raised))] px-3 py-1 text-[13px] font-semibold text-dominant">{$_("TEACHABLE_MACHINE_REQUIRED")}</span>
								{:else}
									<IconButton
										icon={faTrash}
										label={$_("TEACHABLE_MACHINE_DELETE_CLASS", { values: { name: item.name } })}
										class="text-danger"
										onclick={() => TeachableMachineState.deleteClass(item.id)}
									/>
								{/if}
							</div>

							<div class="flex w-full items-center gap-3 text-[13px] text-muted-foreground">
								<span>{$_("TEACHABLE_MACHINE_SAMPLE_COUNT", { values: { current: item.samples.length, minimum: TeachableMachineState.minimumSamples(item) } })}</span>
								<div class="h-2 flex-1 overflow-hidden rounded-full bg-surface-strong">
									<i class="block h-full rounded-full transition-[width] duration-300 {item.samples.length >= TeachableMachineState.minimumSamples(item) ? 'bg-success' : 'bg-dominant'}" style:width={`${Math.min(100, (item.samples.length / TeachableMachineState.minimumSamples(item)) * 100)}%`}></i>
								</div>
							</div>

							{#if item.isBackground}
								<p class="m-0 text-[13px] text-muted-foreground">{$_("TEACHABLE_MACHINE_BACKGROUND_HINT")}</p>
							{/if}

							{#if item.samples.length}
								<div class="flex w-full gap-2 overflow-x-auto pb-1" aria-label={$_("TEACHABLE_MACHINE_CLASS_SAMPLES", { values: { name: item.name } })}>
									{#each item.samples as sample, index (sample.id)}
										<div class="relative shrink-0">
											<Spectrogram logMel={sample.logMel} label={$_("TEACHABLE_MACHINE_SAMPLE_SPECTROGRAM", { values: { name: item.name, number: index + 1 } })} />
											<IconButton
												icon={faXmark}
												label={$_("TEACHABLE_MACHINE_DELETE_SAMPLE", { values: { number: index + 1 } })}
												variant="secondary"
												size="icon-xs"
												class="absolute right-1 top-1"
												iconClass="size-3!"
												onclick={() => TeachableMachineState.deleteSample(item.id, sample.id)}
											/>
										</div>
									{/each}
								</div>
							{/if}

							{#if TeachableMachineState.recordingClassId === item.id}
								<RecordingProgress
									total={TeachableMachineState.recordingTotal}
									current={TeachableMachineState.recordingCurrent}
									progress={TeachableMachineState.recordingProgress}
									received={TeachableMachineState.recordingReceived}
									message={TeachableMachineState.recordingMessage}
								/>
							{:else}
								<div class="relative flex w-full items-center gap-2">
									<Button
										variant={primaryAction === item.id ? "default" : "outline"}
										size="sm"
										class="flex-1"
										disabled={!TeachableMachineState.connected || TeachableMachineState.recordingClassId !== null}
										onclick={() => record(item)}
									>
										<Icon icon={faMicrophone} />
										{$_("TEACHABLE_MACHINE_RECORD")}
									</Button>
									<IconButton
										icon={faGear}
										label={$_("TEACHABLE_MACHINE_RECORDING_SETTINGS")}
										variant="outline"
										side="top"
										aria-expanded={batchSettingsClassId === item.id}
										onclick={() => toggleBatchSettings(item.id)}
									/>
									{#if batchSettingsClassId === item.id}
										<div class="absolute bottom-12 right-0 z-20 flex items-center gap-3 rounded-2xl border border-line bg-raised px-4 py-3 shadow-modal">
											<Label for="tm-batch-{item.id}" class="text-[13px] font-medium text-muted-foreground">{$_("TEACHABLE_MACHINE_SAMPLES_PER_RECORDING")}</Label>
											<Input id="tm-batch-{item.id}" class="h-9 w-16" type="number" min={1} max={12} bind:value={batchCounts[item.id]} />
										</div>
									{/if}
								</div>
							{/if}
						</article>
					{/each}
				</div>

				<Button variant="outline" onclick={addClass}><Icon icon={faPlus} />{$_("TEACHABLE_MACHINE_ADD_CLASS")}</Button>
			</section>

			<section class="relative z-10 flex max-h-full min-w-0 flex-col items-stretch gap-4 overflow-y-auto rounded-3xl border border-line bg-raised p-6" data-stage="train">
				<div class="flex items-center gap-3">
					<StepNumber number={2} state={!TeachableMachineState.canTrain ? "locked" : TeachableMachineState.model ? "done" : "active"} />
					<div><h2 class="m-0 text-[20px]">{$_("TEACHABLE_MACHINE_TRAIN_TITLE")}</h2><p class="mt-1 text-[13px] text-muted-foreground">{$_("TEACHABLE_MACHINE_TRAIN_DESC")}</p></div>
				</div>

				<Locked locked={!TeachableMachineState.canTrain} reason={$_("TEACHABLE_MACHINE_MINIMUM_SAMPLES")}>
					<div class="flex flex-col gap-4">
						<TipCard title={$_("TEACHABLE_MACHINE_TIP_TRAIN_TITLE")} text={$_("TEACHABLE_MACHINE_TIP_TRAIN_TEXT")} />

						<Button
							variant={primaryAction === "train" ? "default" : "outline"}
							disabled={!TeachableMachineState.canTrain || TeachableMachineState.training || TeachableMachineState.recordingClassId !== null}
							onclick={() => TeachableMachineState.train()}
						>
							<Icon icon={faPlay} />
							{TeachableMachineState.training ? $_("TEACHABLE_MACHINE_TRAINING") : TeachableMachineState.model ? $_("TEACHABLE_MACHINE_TRAIN_AGAIN") : $_("TEACHABLE_MACHINE_TRAIN_MODEL")}
						</Button>

						{#if TeachableMachineState.training}
							<div class="flex flex-col gap-2 text-[13px] font-medium">
								<span>{$_("TEACHABLE_MACHINE_TRAINING_PROGRESS", { values: { epoch: lastLoss?.epoch ?? 0, total: TeachableMachineState.settings.epochs } })}</span>
								<Progress value={((lastLoss?.epoch ?? 0) / TeachableMachineState.settings.epochs) * 100} />
							</div>
						{/if}

						<div class="rounded-2xl border border-line bg-surface p-4">
							<div class="flex justify-between gap-2 text-[13px]">
								<strong>{$_("TEACHABLE_MACHINE_TRAINING_LOSS")}</strong>
								{#if lastLoss}<span class="text-muted-foreground">{$_("TEACHABLE_MACHINE_EPOCH_LOSS", { values: { epoch: lastLoss.epoch, loss: lastLoss.loss.toFixed(4) } })}</span>{/if}
							</div>
							<p class="m-0 mt-1 text-[13px] text-muted-foreground">{$_("TEACHABLE_MACHINE_TRAINING_LOSS_DESC")}</p>
							<LineChart
								values={TeachableMachineState.lossHistory.map((point) => point.loss)}
								label={$_("TEACHABLE_MACHINE_TRAINING_LOSS_GRAPH")}
								placeholder={$_("TEACHABLE_MACHINE_LOSS_PLACEHOLDER")}
							/>
						</div>

						{#if TeachableMachineState.model}
							<div class="flex flex-col gap-1 rounded-2xl border border-[color-mix(in_srgb,var(--success)_30%,var(--bg))] bg-[color-mix(in_srgb,var(--success)_8%,var(--raised))] px-4 py-3 text-[13px]">
								<strong>{$_("TEACHABLE_MACHINE_FINAL_ACCURACY", { values: { accuracy: (TeachableMachineState.model.finalAccuracy * 100).toFixed(1) } })}</strong>
								<span>{$_("TEACHABLE_MACHINE_FINAL_ACCURACY_DESC")}</span>
								<span>{$_("TEACHABLE_MACHINE_TRAINED_SAMPLE_SUMMARY", { values: { recorded: TeachableMachineState.model.realSamples, augmented: TeachableMachineState.model.generatedSamples } })}</span>
							</div>
						{/if}

						<Collapsible.Root bind:open={advanced} class="flex flex-col gap-4 border-t border-line pt-3 text-left">
							<Collapsible.Trigger>
								{#snippet child({ props })}
									<Button {...props} variant="ghost" size="sm" class="self-start">
										<Icon icon={faChevronDown} class="transition-transform duration-150 {advanced ? 'rotate-180' : ''}" />
										{$_("TEACHABLE_MACHINE_ADVANCED_SETTINGS")}
									</Button>
								{/snippet}
							</Collapsible.Trigger>
							<Collapsible.Content>
							<Field.Group class="gap-6">
								<Field.Field>
									<Field.Label for="tm-epochs">{$_("TEACHABLE_MACHINE_EPOCHS")}</Field.Label>
									<Input id="tm-epochs" type="number" min={1} max={1000} bind:value={TeachableMachineState.settings.epochs} aria-describedby="tm-epochs-hint" />
									<Field.Description id="tm-epochs-hint">{$_("TEACHABLE_MACHINE_EPOCHS_HINT")}</Field.Description>
								</Field.Field>
								<Field.Field>
									<Field.Label for="tm-learning-rate">{$_("TEACHABLE_MACHINE_LEARNING_RATE")}</Field.Label>
									<Input id="tm-learning-rate" type="number" min={0.000001} max={1} step={0.001} bind:value={TeachableMachineState.settings.learningRate} aria-describedby="tm-learning-rate-hint" />
									<Field.Description id="tm-learning-rate-hint">{$_("TEACHABLE_MACHINE_LEARNING_RATE_HINT")}</Field.Description>
								</Field.Field>
								<Field.Field>
									<Field.Label for="tm-batch-size">{$_("TEACHABLE_MACHINE_BATCH_SIZE")}</Field.Label>
									<Input id="tm-batch-size" type="number" min={1} max={256} bind:value={TeachableMachineState.settings.batchSize} aria-describedby="tm-batch-size-hint" />
									<Field.Description id="tm-batch-size-hint">{$_("TEACHABLE_MACHINE_BATCH_SIZE_HINT")}</Field.Description>
								</Field.Field>
								<Field.Field>
									<Field.Label for="tm-l2">{$_("TEACHABLE_MACHINE_L2_REGULARIZATION")}</Field.Label>
									<Input id="tm-l2" type="number" min={0} max={1} step={0.0001} bind:value={TeachableMachineState.settings.l2} aria-describedby="tm-l2-hint" />
									<Field.Description id="tm-l2-hint">{$_("TEACHABLE_MACHINE_L2_REGULARIZATION_HINT")}</Field.Description>
								</Field.Field>
								<Field.Field>
									<Field.Label for="tm-variations">{$_("TEACHABLE_MACHINE_VARIATIONS_PER_SAMPLE")}</Field.Label>
									<Input id="tm-variations" type="number" min={0} max={12} bind:value={TeachableMachineState.settings.variationsPerSample} aria-describedby="tm-variations-hint" />
									<Field.Description id="tm-variations-hint">{$_("TEACHABLE_MACHINE_VARIATIONS_PER_SAMPLE_HINT")}</Field.Description>
								</Field.Field>
								<Field.Field orientation="horizontal">
									<Field.Content>
										<Field.Label for="tm-noise-layering">{$_("TEACHABLE_MACHINE_LAYER_BACKGROUND_NOISE")}</Field.Label>
										<Field.Description id="tm-noise-layering-hint">{$_("TEACHABLE_MACHINE_LAYER_BACKGROUND_NOISE_HINT")}</Field.Description>
									</Field.Content>
									<Switch id="tm-noise-layering" bind:checked={TeachableMachineState.settings.noiseLayering} aria-describedby="tm-noise-layering-hint" />
								</Field.Field>
							</Field.Group>
							</Collapsible.Content>
						</Collapsible.Root>
					</div>
				</Locked>
			</section>

			<section class="relative z-10 flex max-h-full min-w-0 flex-col items-stretch gap-4 overflow-y-auto rounded-3xl border border-line bg-raised p-6" data-stage="test">
				<div class="flex items-center gap-3">
					<StepNumber number={3} state={!TeachableMachineState.model ? "locked" : "active"} />
					<div><h2 class="m-0 text-[20px]">{$_("TEACHABLE_MACHINE_TEST_TITLE")}</h2><p class="mt-1 text-[13px] text-muted-foreground">{$_("TEACHABLE_MACHINE_TEST_DESC")}</p></div>
				</div>

				<Locked locked={!TeachableMachineState.model} reason={$_("TEACHABLE_MACHINE_TRAIN_TO_TEST")}>
					<div class="flex flex-col gap-4">
						<TipCard icon={faEarListen} title={$_("TEACHABLE_MACHINE_TIP_TEST_TITLE")} text={$_("TEACHABLE_MACHINE_TIP_TEST_TEXT")} />

						<Button
							variant={primaryAction === "test" && !TeachableMachineState.listening ? "default" : "outline"}
							disabled={!TeachableMachineState.model || !TeachableMachineState.connected || TeachableMachineState.recordingClassId !== null}
							onclick={() => TeachableMachineState.listening ? TeachableMachineState.stopListening() : TeachableMachineState.startListening()}
						>
							<Icon icon={TeachableMachineState.listening ? faCircleStop : faMicrophone} />
							{TeachableMachineState.listening ? $_("TEACHABLE_MACHINE_STOP_LISTENING") : $_("TEACHABLE_MACHINE_START_LISTENING")}
						</Button>

						<div class="flex max-h-80 flex-col gap-4 overflow-auto">
							{#each TeachableMachineState.classes as item, index (item.id)}
								<div>
									<div class="mb-2 flex justify-between gap-2 text-[14px]"><strong class="font-semibold">{item.name}</strong><span class="tabular-nums text-muted-foreground">{Math.round((TeachableMachineState.activations[index] ?? 0) * 100)}%</span></div>
									<div class="h-4 overflow-hidden rounded-full bg-surface-strong">
										<i class="block h-full rounded-full bg-dominant transition-[width] duration-100" style:width={`${(TeachableMachineState.activations[index] ?? 0) * 100}%`}></i>
									</div>
								</div>
							{/each}
						</div>

						{#if TeachableMachineState.model}
							<p class="m-0 text-[13px] text-muted-foreground">{$_("TEACHABLE_MACHINE_USE_HINT")}</p>
						{/if}
					</div>
				</Locked>
			</section>
		</div>
	</div>
</Windowed>
