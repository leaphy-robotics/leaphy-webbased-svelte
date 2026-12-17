<script lang="ts">
/**
 * A sensor explanation: the animation on a tile with a pause button, and the
 * three steps it shows written out underneath. The step on screen is marked.
 */
import { faPause, faPlay } from "@fortawesome/free-solid-svg-icons";
import { _ } from "svelte-i18n";
import IconButton from "$components/app/IconButton.svelte";
import type { Explainer } from "$domain/blockly/explainers";
import "./art.css";

interface Props {
	explainer: Explainer;
	/** Leave the written steps out, for when other text already explains the block */
	compact?: boolean;
	/** The three steps in other words than the standard ones, e.g. written for this student's program */
	texts?: string[];
}
const { explainer, compact = false, texts }: Props = $props();

let playing = $state(true);
let step = $state(0);
</script>

<div class="flex flex-col gap-4">
	<div class="relative overflow-hidden rounded-xl border border-line bg-surface">
		<explainer.component
			{...explainer.props}
			{playing}
			bind:step
			label={$_(explainer.title)}
		/>
		<IconButton
			icon={playing ? faPause : faPlay}
			label={$_(playing ? "SENSOR_PAUSE" : "SENSOR_PLAY")}
			side="left"
			class="absolute top-2 right-2"
			onclick={() => (playing = !playing)}
		/>
	</div>

	{#if !compact}
		<ol class="m-0 flex list-none flex-col gap-3 p-0">
			{#each explainer.steps as key, index}
				{@const current = step === index}
				<li class="flex gap-3 transition-colors duration-150 {current ? 'text-foreground' : 'text-muted-foreground'}" aria-current={current ? "step" : undefined}>
					<span class="mt-px grid size-6 shrink-0 place-items-center rounded-full text-sm font-bold tabular-nums transition-colors duration-150 {current ? 'bg-primary text-primary-foreground' : 'bg-surface-strong'}">
						{index + 1}
					</span>
					<span>{texts?.[index] ?? $_(key)}</span>
				</li>
			{/each}
		</ol>
	{/if}
</div>
