<script lang="ts">
import {
	faArrowRight,
	faBrain,
	faChevronDown,
	faRotateRight,
	faSliders,
} from "@fortawesome/free-solid-svg-icons";
import { _ } from "svelte-i18n";
import LineChart from "$components/app/LineChart.svelte";
import StatusBanner from "$components/app/StatusBanner.svelte";
import ModelStructure from "$components/core/popups/popups/ModelStructure.svelte";
import StepIntro from "$components/workspace/ml/StepIntro.svelte";
import { Button } from "$lib/components/ui/button/index.js";
import * as Collapsible from "$lib/components/ui/collapsible/index.js";
import * as Field from "$lib/components/ui/field/index.js";
import { Icon } from "$lib/components/ui/icon/index.js";
import { Input } from "$lib/components/ui/input/index.js";
import { Label } from "$lib/components/ui/label/index.js";
import { Progress } from "$lib/components/ui/progress/index.js";
import MLState, { MIN_SAMPLES_PER_CLASS } from "$state/ml.svelte";
import PopupState from "$state/popup.svelte";

const busy = $derived(
	MLState.trainingState === "training" ||
		MLState.trainingState === "converting",
);
const lastPoint = $derived(
	MLState.trainingHistory[MLState.trainingHistory.length - 1],
);

function editModel() {
	PopupState.open({
		component: ModelStructure,
		data: {},
		allowInteraction: false,
	});
}
</script>

<div class="flex flex-col gap-8">
	<StepIntro title={$_("ML_TRAIN_TITLE")} description={$_("ML_TRAIN_DESC")} />

	<section class="flex flex-col gap-3 text-left">
		<div class="flex flex-col">
			<h2 class="m-0 text-[18px]">{$_("ML_EXAMPLES_PER_CLASS")}</h2>
			<span class="text-sm text-muted-foreground">{$_("ML_EXAMPLES_PER_CLASS_DESC")}</span>
		</div>
		<div class="flex flex-col overflow-hidden rounded-2xl border border-line bg-surface">
			{#each MLState.classes as classData, index (classData.id)}
				{@const available = MLState.available[index] ?? 0}
				<div class="grid grid-cols-[minmax(0,1fr)_minmax(120px,240px)_110px] items-center gap-4 border-b border-line px-4 py-2 last:border-b-0">
					<div class="flex flex-col">
						<span class="truncate font-bold">{classData.name}</span>
						<span class="text-sm text-muted-foreground">{$_("ML_EXAMPLES_RECORDED", { values: { count: available } })}</span>
					</div>
					<div class="h-2 overflow-hidden rounded-full bg-surface-strong">
						<div class="h-full rounded-full {available >= MIN_SAMPLES_PER_CLASS ? 'bg-success' : 'bg-warning'}" style:width={`${Math.min(100, (available / Math.max(1, ...MLState.available)) * 100)}%`}></div>
					</div>
					<div class="flex flex-col gap-1">
						<Label for="ml-use-{classData.id}" class="text-sm font-medium text-muted-foreground">{$_("ML_USE_EXAMPLES")}</Label>
						<Input id="ml-use-{classData.id}" type="number" min={1} max={available} bind:value={MLState.distribution[index]} />
					</div>
				</div>
			{/each}
		</div>
		{#if MLState.trainingIssues.length > 0}
			<StatusBanner
				kind="warning"
				title={$_("ML_NOT_ENOUGH_EXAMPLES")}
				message={MLState.trainingIssues.map((issue) => $_(issue.key, { values: issue.values })).join(" ")}
			/>
		{/if}
	</section>

	<Collapsible.Root class="flex flex-col gap-4 border-t border-line pt-3 text-left">
		<Collapsible.Trigger>
			{#snippet child({ props })}
				<Button {...props} variant="ghost" size="sm" class="group/advanced self-start">
					<Icon icon={faChevronDown} class="transition-transform duration-150 group-data-[state=open]/advanced:rotate-180" />
					{$_("ML_ADVANCED")}
				</Button>
			{/snippet}
		</Collapsible.Trigger>
		<Collapsible.Content>
			<Field.Group class="gap-6">
				<Field.Field>
					<Field.Label for="ml-epochs">{$_("ML_EPOCHS")}</Field.Label>
					<Input id="ml-epochs" class="w-40!" type="number" min={1} max={1000} bind:value={MLState.epochs} aria-describedby="ml-epochs-hint" />
					<Field.Description id="ml-epochs-hint">{$_("ML_EPOCHS_HINT")}</Field.Description>
				</Field.Field>
				<Field.Field>
					<Field.Content>
						<Field.Title>{$_("ML_MODEL_STRUCTURE")}</Field.Title>
						<Field.Description>{$_("ML_MODEL_STRUCTURE_HINT")}</Field.Description>
					</Field.Content>
					<Button variant="outline" class="w-auto! self-start" onclick={editModel}><Icon icon={faSliders} />{$_("ML_ADVANCED_EDIT_MODEL")}</Button>
				</Field.Field>
			</Field.Group>
		</Collapsible.Content>
	</Collapsible.Root>

	<section class="flex flex-col gap-3 text-left">
		{#if MLState.trainingState === "training" && !lastPoint}
			<StatusBanner kind="loading" title={$_("ML_TRAINING_PREPARING")} message={$_("ML_TRAINING_PREPARING_DESC")} />
			<Progress value={0} />
		{:else if MLState.trainingState === "training"}
			<StatusBanner
				kind="loading"
				title={$_("ML_TRAINING_PROGRESS", { values: { epoch: lastPoint?.epoch ?? 0, total: MLState.epochs } })}
				message={$_("ML_TRAINING_PROGRESS_DESC")}
			/>
			<Progress value={((lastPoint?.epoch ?? 0) / MLState.epochs) * 100} />
		{:else if MLState.trainingState === "converting"}
			<StatusBanner kind="loading" title={$_("ML_CONVERTING")} message={$_("ML_CONVERTING_DESC")} />
			<Progress value={100} />
		{:else if MLState.trainingState === "error"}
			<StatusBanner kind="error" title={$_("ML_TRAINING_FAILED")} message={MLState.trainingError ? $_(MLState.trainingError) : undefined}>
				{#snippet actions()}
					<Button variant="outline" size="sm" onclick={() => MLState.train()}><Icon icon={faRotateRight} />{$_("TRY_AGAIN")}</Button>
				{/snippet}
			</StatusBanner>
		{:else if MLState.isTrained}
			<StatusBanner kind="success" title={$_("ML_TRAINING_DONE")} message={$_("ML_TRAINING_DONE_DESC")}>
				{#snippet actions()}
					<Button variant="outline" size="sm" onclick={() => MLState.next()}>{$_("ML_SEE_RESULTS")}<Icon icon={faArrowRight} /></Button>
				{/snippet}
			</StatusBanner>
		{/if}

		{#if MLState.trainingHistory.length > 0}
			<div class="flex flex-col gap-1 rounded-2xl border border-line bg-surface p-4">
				<div class="flex justify-between text-sm">
					<strong>{$_("ML_MISTAKES")}</strong>
					{#if lastPoint}<span class="text-muted-foreground">{$_("ML_PRACTICE_SCORE", { values: { accuracy: Math.round(lastPoint.accuracy * 100) } })}</span>{/if}
				</div>
				<span class="text-sm text-muted-foreground">{$_("ML_MISTAKES_DESC")}</span>
				<LineChart values={MLState.trainingHistory.map((point) => point.loss)} label={$_("ML_MISTAKES")} />
			</div>
		{/if}

		<div>
			<Button
				variant="outline"
				onclick={() => MLState.train()}
				loading={busy}
				disabled={MLState.trainingIssues.length > 0}
			>
				<Icon icon={faBrain} />
				{MLState.isTrained ? $_("ML_TRAIN_AGAIN") : $_("ML_TRAIN")}
			</Button>
		</div>
	</section>
</div>
