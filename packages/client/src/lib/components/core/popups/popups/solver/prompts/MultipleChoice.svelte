<script lang="ts">
import { faPaperPlane } from "@fortawesome/free-solid-svg-icons";
import { _ } from "svelte-i18n";
import { Button } from "$lib/components/ui/button/index.js";
import { Icon } from "$lib/components/ui/icon/index.js";
import { Input } from "$lib/components/ui/input/index.js";
import type { MultipleChoiceQuestion } from "../types";

interface Props {
	question: MultipleChoiceQuestion;
}

let { question }: Props = $props();

let otherAnswer = $state("");

const hasOther = $derived(question.choices.includes("%SOMETHING_ELSE%"));
const filteredChoices = $derived(
	question.choices.filter((c) => c !== "%SOMETHING_ELSE%"),
);
</script>

<div class="flex min-w-[400px] flex-col gap-3 rounded-xl bg-surface p-4">
	<div class="font-semibold">{question.question}</div>
	<!-- Picking a choice answers straight away, so these are buttons, not radios. -->
	<ul class="flex flex-col gap-2">
		{#each filteredChoices as choice}
			<li>
				<button type="button" class="flex min-h-12 w-full cursor-pointer items-center rounded-xl border border-line bg-raised px-4 text-left font-semibold outline-none transition-colors duration-150 hover:bg-surface focus-visible:ring-4 focus-visible:ring-ring/30" onclick={() => question.respond(choice)}>
					{choice}
				</button>
			</li>
		{/each}
	</ul>
	{#if hasOther}
		<form
			class="flex items-center gap-2"
			onsubmit={(e) => {
				e.preventDefault();
				question.respond(otherAnswer);
			}}
		>
			<Input class="flex-1" bind:value={otherAnswer} placeholder={$_("OTHER_ANSWER")} aria-label={$_("OTHER_ANSWER")} />
			<Button type="submit"><Icon icon={faPaperPlane} />{$_("SUBMIT_OTHER_ANSWER")}</Button>
		</form>
	{/if}
</div>
