<script lang="ts">
import { faArrowLeft, faArrowRight } from "@fortawesome/free-solid-svg-icons";
import { _ } from "svelte-i18n";
import ComponentRenderer from "$components/app/ComponentRenderer.svelte";
import MLAnimation from "$components/app/explainers/MLAnimation.svelte";
import SensorExplainer from "$components/app/explainers/SensorExplainer.svelte";
import GuidePanel from "$components/app/GuidePanel.svelte";
import Stepper from "$components/app/Stepper.svelte";
import RobotStatus from "$components/workspace/ml/RobotStatus.svelte";
import { Button } from "$lib/components/ui/button/index.js";
import { Icon } from "$lib/components/ui/icon/index.js";
import MLState, { steps } from "$state/ml.svelte.js";
import { getGuides } from "./guide";

const guides = $derived(getGuides());
const guide = $derived(guides[MLState.stepIndex]);
const nextGuide = $derived(guides[MLState.stepIndex + 1]);
const isLast = $derived(MLState.stepIndex >= steps.length - 1);
const nextLocked = $derived(!isLast && MLState.stepIndex >= MLState.maxStep);
</script>

<div class="absolute top-0 left-0 flex h-[var(--full-height)] w-full flex-col bg-background text-foreground">
	<header class="border-b border-line bg-raised px-8 py-3">
		<Stepper
			current={MLState.stepIndex}
			onselect={(index) => MLState.goTo(index)}
			steps={guides.map((step, index) => ({
				title: $_(step.title),
				done: index < MLState.maxStep,
				locked: index > MLState.maxStep,
				reason: step.lockedReason ? $_(step.lockedReason) : undefined,
			}))}
		/>
	</header>

	<div class="mx-auto grid min-h-0 w-full max-w-[1440px] flex-1 grid-cols-[minmax(0,1fr)_320px] gap-6 px-8 py-6 max-[1000px]:flex max-[1000px]:flex-col max-[1000px]:overflow-auto">
		<main class="min-h-0 overflow-auto rounded-3xl border border-line bg-raised p-8 max-[1000px]:shrink-0 max-[1000px]:overflow-visible">
			<ComponentRenderer component={MLState.step} />
		</main>

		<aside class="flex min-h-0 flex-col gap-6 overflow-auto max-[1000px]:shrink-0 max-[1000px]:overflow-visible">
			<GuidePanel
				title={$_("ML_WHAT_TO_DO")}
				items={guide.checklist.map((item) => ({ label: $_(item.key, { values: item.values }), done: item.done }))}
				tip={{ title: $_(guide.tip.title), text: $_(guide.tip.text) }}
			>
				{#snippet art()}
					{#key guide.art}
						<SensorExplainer
							compact
							explainer={{ title: guide.tip.title, component: MLAnimation, props: { kind: guide.art }, steps: [] }}
						/>
					{/key}
				{/snippet}
			</GuidePanel>
			{#if MLState.connected}
				<RobotStatus />
			{/if}
		</aside>
	</div>

	<footer class="flex items-center justify-between gap-6 border-t border-line bg-raised px-8 py-3">
		<Button variant="outline" onclick={() => MLState.previous()} disabled={MLState.stepIndex === 0}><Icon icon={faArrowLeft} />{$_("PREVIOUS")}</Button>
		<span class="text-center text-[14px] text-muted-foreground">
			{#if isLast}
				{$_("ML_FINISH_HINT")}
			{:else if nextLocked}
				{$_(nextGuide.lockedReason)}
			{:else}
				{$_("ML_STEP", { values: { step: MLState.stepIndex + 1, total: steps.length } })}
			{/if}
		</span>
		<Button onclick={() => MLState.next()} disabled={isLast || nextLocked}>{$_("NEXT")}<Icon icon={faArrowRight} /></Button>
	</footer>
</div>
