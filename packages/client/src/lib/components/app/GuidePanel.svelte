<script lang="ts">
import Checklist, {
	type ChecklistItem,
} from "$components/app/Checklist.svelte";
import TipCard from "$components/app/TipCard.svelte";

interface Props {
	title: string;
	items: ChecklistItem[];
	tip?: { title: string; text: string };
}
const { title, items, tip }: Props = $props();
</script>

<section class="flex flex-col gap-4 rounded-3xl border border-line bg-raised p-6">
	<h2 class="m-0 text-left text-[18px]">{title}</h2>
	<Checklist {items} />
	{#if tip}
		<TipCard title={tip.title} text={tip.text} />
	{/if}
</section>
