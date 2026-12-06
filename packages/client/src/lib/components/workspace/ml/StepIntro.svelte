<script lang="ts">
interface Props {
	title: string;
	description: string;
}
const { title, description }: Props = $props();
</script>

<div class="flex flex-col gap-2 text-left">
	<h1 class="m-0">{title}</h1>
	<p class="m-0 max-w-[60ch] text-[17px] text-muted-foreground">{description}</p>
</div>
