<script lang="ts">
/** A finished step of a guided project. Small, then on to the next one. */
import { faCheck, faStar } from "@fortawesome/free-solid-svg-icons";
import { _ } from "svelte-i18n";
import { Icon } from "$lib/components/ui/icon/index.js";

interface Props {
	step: string;
	final: boolean;
}
const { step, final }: Props = $props();
</script>

<div class="celebration flex items-center gap-3 rounded-xl border border-success/40 bg-success/10 p-3" role="status">
	<span class="pop grid size-8 shrink-0 place-items-center rounded-full bg-success text-white">
		<Icon icon={final ? faStar : faCheck} class="size-4" />
	</span>
	<div class="min-w-0">
		<p class="m-0 text-[15px] font-semibold">{$_(final ? "HELPROBOT_PROJECT_DONE" : "HELPROBOT_STEP_DONE")}</p>
		<p class="m-0 text-sm text-muted-foreground">{final ? $_("HELPROBOT_PROJECT_DONE_TEXT") : step}</p>
	</div>
</div>

<style>
	.pop {
		animation: pop 200ms ease-out;
	}

	@keyframes pop {
		from {
			transform: scale(0.6);
			opacity: 0;
		}
	}

	@media (prefers-reduced-motion: reduce) {
		.pop {
			animation: none;
		}
	}
</style>
