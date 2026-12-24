<script lang="ts">
/** Switches for the shields on a loose Nano. A shield that the blocks need can't be taken off. */
import { arduino } from "@leaphy-robotics/leaphy-blocks";
import { _ } from "svelte-i18n";
import Shields from "$domain/blockly/shields.svelte";
import { Label } from "$lib/components/ui/label/index.js";
import { Switch } from "$lib/components/ui/switch/index.js";
import BlocklyState from "$state/blockly.svelte";
import { track } from "$state/utils";
import WorkspaceState from "$state/workspace.svelte";
import { switchClass } from "./switch";

const id = $props.id();

const optional = $derived.by(() => {
	track(WorkspaceState.robot);
	return arduino.hasOptionalShields;
});
const required = $derived.by(() => {
	track(WorkspaceState.code);
	return arduino.requiredShields(BlocklyState.workspace);
});

const SHIELDS = [
	{ shield: "i2c", name: "SHIELD_I2C" },
	{ shield: "motors", name: "SHIELD_MOTORS" },
] as const;
</script>

{#if optional}
	<div class="flex flex-wrap gap-x-6" role="group" aria-label={$_("SHIELDS")}>
		{#each SHIELDS as { shield, name }}
			<div class="flex min-h-11 items-center gap-2">
				<Switch
					id="{id}-{shield}"
					size="sm"
					class={switchClass}
					disabled={required[shield]}
					bind:checked={
						() => required[shield] || Shields.current[shield],
						(shown) => Shields.toggle(shield, shown)
					}
				/>
				<Label for="{id}-{shield}" class="flex-col items-start gap-0 text-[13px] font-medium peer-disabled:opacity-100">
					{$_(name)}
					{#if required[shield]}
						<span class="font-normal text-muted-foreground">{$_("SHIELD_REQUIRED")}</span>
					{/if}
				</Label>
			</div>
		{/each}
	</div>
{/if}
