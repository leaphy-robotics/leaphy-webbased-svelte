<script lang="ts">
/** Replies the help robot suggests, for the student to send with one click. */
import { _ } from "svelte-i18n";
import { Button } from "$lib/components/ui/button/index.js";
import HelpRobot from "$state/helprobot.svelte";

interface Props {
	onpick: (suggestion: string) => void;
	class?: string;
}
const { onpick, class: className = "" }: Props = $props();
</script>

{#if HelpRobot.suggestions.length && !HelpRobot.busy}
	<div class="flex flex-wrap gap-2 {className}" role="group" aria-label={$_("HELPROBOT_SUGGESTIONS")}>
		{#each HelpRobot.suggestions as suggestion}
			<Button variant="outline" size="sm" class="h-auto min-h-9 max-w-full whitespace-normal py-1.5 text-left leading-snug" onclick={() => onpick(suggestion)} data-testid="helprobot-suggestion">{suggestion}</Button>
		{/each}
	</div>
{/if}
