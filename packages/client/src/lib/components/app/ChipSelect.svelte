<script lang="ts">
/** Segmented control: one choice out of a few, shown side by side. */
interface Props<Type extends { id: string }> {
	options: [string, Type][];
	value: Type;
	label?: string;
}
let { options, value = $bindable(), label }: Props<any> = $props();
</script>

<div role="radiogroup" aria-label={label} class="flex h-[54px] gap-1 rounded-full border border-line bg-surface p-1">
	{#each options as [name, option]}
		{@const checked = value?.id === option.id}
		<button
			type="button"
			role="radio"
			aria-checked={checked}
			onclick={() => (value = option)}
			class="flex h-11 flex-1 cursor-pointer items-center justify-center rounded-full px-4 font-semibold transition-colors duration-150
				{checked ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:bg-surface-strong hover:text-foreground'}"
		>{name}</button>
	{/each}
</div>
