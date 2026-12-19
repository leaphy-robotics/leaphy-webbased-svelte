<script lang="ts">
/**
 * A "How it works" animation with three steps the help robot wrote for this
 * student. Simple ideas start folded away behind a button: the words in the
 * chat usually explain them well enough.
 */
import { faChevronDown, faPlay } from "@fortawesome/free-solid-svg-icons";
import { _ } from "svelte-i18n";
import SensorExplainer from "$components/app/explainers/SensorExplainer.svelte";
import { isConcept } from "$domain/blockly/explainers";
import { findAnimation } from "$domain/helprobot/animations";
import { Button } from "$lib/components/ui/button/index.js";
import { Icon } from "$lib/components/ui/icon/index.js";

interface Props {
	id: string;
	steps: string[];
}
const { id, steps }: Props = $props();

// svelte-ignore state_referenced_locally
const explainer = findAnimation(id);
// svelte-ignore state_referenced_locally
let open = $state(!isConcept(id));
</script>

{#if explainer}
	<section class="flex flex-col gap-3 rounded-xl border border-line bg-raised p-3" aria-label={$_(explainer.title)}>
		<div class="flex items-center gap-2">
			<h4 class="m-0 min-w-0 flex-1 text-[15px] font-semibold">{$_(explainer.title)}</h4>
			<Button variant="outline" size="xs" aria-expanded={open} onclick={() => (open = !open)}>
				<Icon icon={open ? faChevronDown : faPlay} />{$_(open ? "HELPROBOT_HIDE_EXPLANATION" : "HELPROBOT_SHOW_EXPLANATION")}
			</Button>
		</div>
		{#if open}
			<!-- The step the animation is showing lights up, in the help robot's own words -->
			<SensorExplainer {explainer} texts={steps} />
		{/if}
	</section>
{/if}
