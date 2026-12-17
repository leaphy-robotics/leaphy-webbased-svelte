<script lang="ts">
import { computePosition, flip, shift, size } from "@floating-ui/dom";
import { faGraduationCap } from "@fortawesome/free-solid-svg-icons";
import { onDestroy, onMount } from "svelte";
import { _ } from "svelte-i18n";
import SensorExplainer from "$components/app/explainers/SensorExplainer.svelte";
import { findExplainer } from "$domain/blockly/explainers";
import { Button } from "$lib/components/ui/button/index.js";
import { Icon } from "$lib/components/ui/icon/index.js";
import ExplainState from "$state/explain.svelte";
import HelpRobot from "$state/helprobot.svelte";
import HowItWorks from "$state/howItWorks.svelte";

// The popup is remounted per block ({#key}), so reading these once is right.
// svelte-ignore state_referenced_locally
const block = HowItWorks.block;
// svelte-ignore state_referenced_locally
const explainer = block ? findExplainer(block) : undefined;

// The 60px header plus a 16px gap
const padding = { top: 76, right: 16, bottom: 16, left: 16 };

let element = $state<HTMLDivElement>();
let position = $state<{ x: number; y: number }>();
let opener: Element | null = null;

function click(event: MouseEvent) {
	if (element?.contains(event.target as Node)) return;
	HowItWorks.close();
}

function keydown(event: KeyboardEvent) {
	if (event.key !== "Escape") return;
	event.stopPropagation();
	HowItWorks.close();
}

async function calculatePosition() {
	const anchor = block?.getSvgRoot().querySelector(".blocklyPath");
	if (!anchor || !element) {
		HowItWorks.close();
		return;
	}

	position = await computePosition(anchor, element, {
		placement: "right-start",
		strategy: "fixed",
		middleware: [
			// Beside the block, on whichever side has room (below it when neither does)
			flip({
				padding: 16,
				fallbackPlacements: ["left-start", "bottom-start", "top-start"],
			}),
			shift({ padding }),
			size({
				padding,
				apply({ availableWidth, availableHeight, elements }) {
					Object.assign(elements.floating.style, {
						maxWidth: `${Math.max(0, availableWidth)}px`,
						maxHeight: `${Math.max(0, availableHeight)}px`,
					});
				},
			}),
		],
	});
}

function askHelpRobot(event: MouseEvent) {
	if (!block) return;
	// The click must not reach the body: the popup it opens would take it as a click outside
	event.stopPropagation();
	// The explanation popup takes over, so focus must not go back to the block
	opener = null;
	HowItWorks.close();
	ExplainState.open(block, true);
}

onMount(() => {
	opener = document.activeElement;
	if (!explainer) {
		HowItWorks.close();
		return;
	}
	element?.focus({ preventScroll: true });
	calculatePosition();
});

onDestroy(() => {
	if (opener instanceof HTMLElement && opener.isConnected) {
		opener.focus({ preventScroll: true });
	}
});
</script>

<svelte:body onclick={click} />
<svelte:window onkeydown={keydown} />

{#if explainer}
	<div
		bind:this={element}
		role="dialog"
		aria-label={$_(explainer.title)}
		tabindex="-1"
		class="fixed w-[400px] overflow-y-auto rounded-3xl border border-line bg-raised p-6 text-foreground shadow-modal outline-none"
		style:top={`${position?.y ?? 0}px`}
		style:left={`${position?.x ?? 0}px`}
		style:visibility={position ? "visible" : "hidden"}
	>
		<h2 class="mt-0 mb-4 text-lead">{$_(explainer.title)}</h2>

		<SensorExplainer {explainer} />

		{#if HelpRobot.available}
			<Button variant="secondary" class="mt-6" onclick={askHelpRobot}>
				<Icon icon={faGraduationCap} />{$_("HELPROBOT_ASK_AFTER_ANIMATION")}
			</Button>
		{/if}
	</div>
{/if}
