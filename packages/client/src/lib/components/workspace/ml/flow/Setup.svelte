<script lang="ts">
import { faUsb } from "@fortawesome/free-brands-svg-icons";
import {
	faPlus,
	faRotateRight,
	faXmark,
} from "@fortawesome/free-solid-svg-icons";
import { ml } from "@leaphy-robotics/leaphy-blocks/src/categories/ml";
import { _ } from "svelte-i18n";
import IconButton from "$components/app/IconButton.svelte";
import StatusBanner from "$components/app/StatusBanner.svelte";
import StickerStarling from "$components/app/StickerStarling.svelte";
import AddSensor from "$components/core/popups/popups/AddSensor.svelte";
import Warning from "$components/core/popups/popups/Warning.svelte";
import StepIntro from "$components/workspace/ml/StepIntro.svelte";
import { sensorGroupIcons } from "$components/workspace/ml/sensorIcons";
import { Button } from "$lib/components/ui/button/index.js";
import { Icon } from "$lib/components/ui/icon/index.js";
import MLState from "$state/ml.svelte";
import PopupState from "$state/popup.svelte";

async function addSensor() {
	if (ml.datasets.getItems().length > 0) {
		const confirmed = (await PopupState.open({
			component: Warning,
			data: {
				title: "ML_CLEAR_DATASETS",
			},
			allowInteraction: false,
		})) as boolean;
		if (!confirmed) return;

		ml.datasets.clear();
	}

	await PopupState.open({
		component: AddSensor,
		data: {},
		allowInteraction: false,
		allowOverflow: true,
	});
}

function deleteSensor(id: string) {
	ml.sensors.deleteItem(id);
	ml.maxStep = 0;
	MLState.collectorUpload = "idle";
}
</script>

<div class="flex flex-col gap-8">
	<StepIntro title={$_("ML_PREPARE_TITLE")} description={$_("ML_PREPARE_DESC")} />

	<section class="flex flex-col gap-3 text-left">
		<h2 class="m-0 text-[18px]">{$_("ML_YOUR_SENSORS")}</h2>
		{#if MLState.sensors.length === 0}
			<div class="flex items-center gap-6 rounded-2xl border-2 border-dashed border-line px-6 py-4 text-left">
				<svg viewBox="0 0 136 146" class="h-16 w-auto shrink-0" aria-hidden="true"><StickerStarling eyes="left" /></svg>
				<div class="flex flex-col gap-1">
					<div class="font-semibold">{$_("ML_NO_SENSORS")}</div>
					<div class="text-sm text-muted-foreground">{$_("ML_NO_SENSORS_HINT")}</div>
				</div>
			</div>
		{:else}
			<div class="grid grid-cols-[repeat(auto-fill,minmax(220px,1fr))] gap-3">
				{#each MLState.sensors as sensor (sensor.id)}
					{@const name = sensor.type.renderName(sensor.settings)}
					<div class="flex items-start gap-3 rounded-2xl border border-line bg-surface p-3">
						<Icon icon={sensorGroupIcons[sensor.type.group]} class="mt-0.5 size-5 text-dominant" />
						<div class="flex min-w-0 flex-1 flex-col gap-1">
							<div class="font-bold">{$_(name.translation, { values: name.values })}</div>
							<div class="text-sm text-muted-foreground">{$_(sensor.type.description)}</div>
						</div>
						<IconButton
							icon={faXmark}
							label={$_("ML_REMOVE_SENSOR", { values: { name: $_(name.translation, { values: name.values }) } })}
							class="shrink-0 text-danger"
							onclick={() => deleteSensor(sensor.id)}
						/>
					</div>
				{/each}
			</div>
		{/if}
		<div><Button variant="outline" onclick={addSensor}><Icon icon={faPlus} />{$_("ML_ADD_SENSOR")}</Button></div>
	</section>

	<section class="flex flex-col gap-3 text-left">
		<h2 class="m-0 text-[18px]">{$_("ML_UPLOAD_COLLECTOR_TITLE")}</h2>
		{#if MLState.collectorUpload === "uploading"}
			<StatusBanner kind="loading" title={$_("ML_UPLOADING")} message={$_("ML_UPLOADING_DESC")} />
		{:else if MLState.collectorUpload === "error"}
			<StatusBanner kind="error" title={$_("ML_UPLOAD_FAILED")} message={$_("ML_UPLOAD_FAILED_DESC")}>
				{#snippet actions()}
					<Button variant="outline" size="sm" onclick={() => MLState.uploadCollector()}><Icon icon={faRotateRight} />{$_("TRY_AGAIN")}</Button>
				{/snippet}
			</StatusBanner>
		{:else if MLState.collectorUploaded}
			<StatusBanner kind="success" title={$_("ML_COLLECTOR_UPLOADED")} message={$_("ML_COLLECTOR_UPLOADED_DESC")}>
				{#snippet actions()}
					<Button variant="outline" size="sm" onclick={() => MLState.uploadCollector()}><Icon icon={faUsb} />{$_("ML_UPLOAD_AGAIN")}</Button>
				{/snippet}
			</StatusBanner>
		{:else if !MLState.hasSensors}
			<StatusBanner kind="info" title={$_("ML_ADD_SENSOR_FIRST")} message={$_("ML_UPLOAD_COLLECTOR_DESC")} />
		{:else}
			<StatusBanner kind="info" title={$_("ML_READY_TO_UPLOAD")} message={$_("ML_UPLOAD_COLLECTOR_DESC")}>
				{#snippet actions()}
					<Button variant="outline" size="sm" onclick={() => MLState.uploadCollector()}><Icon icon={faUsb} />{$_("UPLOAD")}</Button>
				{/snippet}
			</StatusBanner>
		{/if}
	</section>
</div>
