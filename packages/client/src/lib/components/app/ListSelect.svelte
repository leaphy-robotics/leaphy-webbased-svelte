<script lang="ts">
/** A list of options to pick one from, as radio rows. */
import { faTriangleExclamation } from "@fortawesome/free-solid-svg-icons";
import type { Snippet } from "svelte";
import * as Alert from "$lib/components/ui/alert/index.js";
import { Icon } from "$lib/components/ui/icon/index.js";

interface Props<Type extends { id: string }> {
	options: [string, Type][];
	value: Type;

	warning?: undefined | string;
	checkEnabled?: (value: unknown) => boolean;
	disabledText?: string;
	disabled?: Snippet;
	disabledSelect?: (value: unknown) => Promise<boolean>;
	render?: Snippet<[string, Type, boolean]>;
	label?: string;
}
let {
	options,
	value = $bindable(),
	warning,
	checkEnabled,
	disabledText,
	disabled,
	disabledSelect,
	render,
	label,
}: Props<any> = $props();

let reloadEnabled = $state(0);
const groupName = `list-select-${Math.random().toString(36).slice(2)}`;

async function onselect(
	option: unknown,
	enabled: boolean,
	input: HTMLInputElement,
) {
	if (!enabled) {
		// Keep the old choice checked until the student agrees
		input.checked = false;
		if (!disabledSelect) return;

		const allow = await disabledSelect(option);
		if (!allow) return;

		reloadEnabled++;
	}

	value = option;
}
</script>

<div class="flex flex-col gap-3">
	{#if warning}
		<Alert.Root class="border-warning/40 bg-warning-surface" role="alert">
			<Icon icon={faTriangleExclamation} class="text-warning" />
			<Alert.Description class="text-foreground">{warning}</Alert.Description>
		</Alert.Root>
	{/if}
	<div role="radiogroup" aria-label={label} class="flex flex-col gap-2">
		{#key reloadEnabled}
			{#each options as [name, option]}
				{@const enabled = checkEnabled ? checkEnabled(option) : true}
				{@const checked = value?.id === option.id}
				<label class="restore-row min-h-14 {enabled ? '' : 'opacity-75'}">
					<input
						type="radio"
						name={groupName}
						class="peer sr-only"
						{checked}
						onchange={(e) => onselect(option, enabled, e.currentTarget)}
					/>
					<span class="radio" aria-hidden="true"></span>
					<span class="flex min-w-0 flex-1 items-center justify-between gap-3 text-left">
						{#if render}
							{@render render(name, option, checked)}
						{:else}
							<span class="font-semibold">{name}</span>
						{/if}
						{#if !enabled}
							{#if disabled}
								{@render disabled()}
							{:else}
								<span class="shrink-0 text-[13px] font-medium text-warning">{disabledText}</span>
							{/if}
						{/if}
					</span>
				</label>
			{/each}
		{/key}
	</div>
</div>
