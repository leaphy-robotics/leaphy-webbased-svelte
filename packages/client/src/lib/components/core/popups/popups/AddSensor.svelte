<script lang="ts">
import { PinSelectorField } from "@leaphy-robotics/leaphy-blocks";
import { ml } from "@leaphy-robotics/leaphy-blocks/src/categories/ml";
import {
	type Sensor,
	type SensorGroup,
	sensors,
} from "@leaphy-robotics/leaphy-blocks/src/categories/ml/sensors";
import { getContext } from "svelte";
import { _ } from "svelte-i18n";
import DialogLayout from "$components/app/DialogLayout.svelte";
import {
	sensorGroupIcons,
	sensorGroupNames,
} from "$components/workspace/ml/sensorIcons";
import { Button } from "$lib/components/ui/button/index.js";
import { Icon } from "$lib/components/ui/icon/index.js";
import { Input } from "$lib/components/ui/input/index.js";
import { Label } from "$lib/components/ui/label/index.js";
import * as Select from "$lib/components/ui/select/index.js";
import MLState from "$state/ml.svelte";
import type { PopupState } from "$state/popup.svelte";

const popupState = getContext<PopupState>("state");

const groups = (["spark", "pins", "i2c"] as SensorGroup[]).map((group) => ({
	group,
	sensors: sensors.filter((sensor) => sensor.group === group),
}));

let sensor = $state<Sensor>(sensors[0]);
const parsedSensor = $derived.by(() => {
	const parsed = structuredClone(sensor);
	parsed.settings = parsed.settings.map((setting) => {
		if (setting.type === "pin") {
			return {
				...setting,
				type: "select",
				options: PinSelectorField.getOptions(
					setting.pinType as "digital" | "analog" | "pwm",
				),
			};
		}

		return setting;
	});

	return parsed;
});

function createSettings(sensor: Sensor) {
	const settings: Record<string, unknown> = {};
	sensor.settings.forEach((setting) => {
		switch (setting.type) {
			case "select": {
				settings[setting.id] = setting.default || setting.options[0][1];
				break;
			}
			case "text": {
				settings[setting.id] = "";
				break;
			}
		}
	});

	return settings;
}

let settings = $state<Record<string, any>>({});
$effect(() => {
	settings = createSettings(parsedSensor);
});

function cancel() {
	popupState.close();
}

function addSensor() {
	ml.sensors.createItem({
		type: sensor,
		settings,
	});
	popupState.close();
	ml.maxStep = 0;
	MLState.collectorUpload = "idle";
}
</script>

<DialogLayout
	title={$_("ML_ADD_SENSOR_TITLE")}
	description={$_("ML_ADD_SENSOR_DESC")}
	width="w-[640px]"
	class="max-h-[85vh] overflow-auto"
>
	{#each groups as { group, sensors: groupSensors }}
		<section class="flex flex-col gap-2">
			<h3 class="flex items-center gap-2 text-[15px]">
				<Icon icon={sensorGroupIcons[group]} class="text-muted-foreground" />
				{$_(sensorGroupNames[group])}
			</h3>
			<div class="grid grid-cols-2 gap-2" role="radiogroup" aria-label={$_(sensorGroupNames[group])}>
				{#each groupSensors as option}
					<button
						type="button"
						role="radio"
						aria-checked={sensor === option}
						onclick={() => sensor = option}
						class="flex cursor-pointer flex-col gap-1 rounded-xl border p-3 text-left outline-none transition-colors duration-150 focus-visible:ring-4 focus-visible:ring-ring/30
							{sensor === option ? 'border-primary bg-[color-mix(in_srgb,var(--dominant)_7%,var(--raised))]' : 'border-line bg-raised hover:bg-surface'}"
					>
						<span class="font-semibold">{$_(option.name)}</span>
						<span class="text-[13px] text-muted-foreground">{$_(option.description)}</span>
					</button>
				{/each}
			</div>
		</section>
	{/each}

	{#each parsedSensor.settings as setting}
		{@const fieldId = `sensor-setting-${setting.id}`}
		<div class="flex flex-col gap-2">
			<Label for={fieldId}>{$_(setting.name)}</Label>
			{#if setting.description}
				<p id="{fieldId}-hint" class="text-[13px] text-muted-foreground">{$_(setting.description)}</p>
			{/if}
			{#if setting.type === 'select'}
				{@const selected = setting.options.findIndex(([, data]) => data === settings[setting.id])}
				<!-- bits-ui works with string values; the options can hold anything, so we select by index. -->
				<Select.Root
					type="single"
					value={String(selected)}
					onValueChange={(index) => (settings[setting.id] = setting.options[Number(index)]?.[1])}
				>
					<Select.Trigger id={fieldId} class="w-full" aria-describedby={setting.description ? `${fieldId}-hint` : undefined}>
						<span class="truncate">{$_(setting.options[selected]?.[0] || "")}</span>
					</Select.Trigger>
					<Select.Content>
						{#each setting.options as [name], index (index)}
							<Select.Item value={String(index)} label={$_(name)} />
						{/each}
					</Select.Content>
				</Select.Root>
			{:else if setting.type === 'text'}
				<Input id={fieldId} bind:value={settings[setting.id]} aria-describedby={setting.description ? `${fieldId}-hint` : undefined} />
			{/if}
		</div>
	{/each}

	{#snippet footer()}
		<Button variant="outline" onclick={cancel}>{$_("CANCEL")}</Button>
		<Button onclick={addSensor}>{$_("ML_ADD_SENSOR")}</Button>
	{/snippet}
</DialogLayout>
