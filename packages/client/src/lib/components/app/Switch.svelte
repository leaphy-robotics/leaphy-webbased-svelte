<script lang="ts">
import { Label } from "$lib/components/ui/label/index.js";
import { Switch } from "$lib/components/ui/switch/index.js";

interface Props {
	name: string;
	checked: boolean;
	/** Kept for older callers. */
	mode?: "background" | "secondary";
}
let { name, checked = $bindable() }: Props = $props();

const id = `switch-${Math.random().toString(36).slice(2)}`;
</script>

<div class="flex min-h-11 items-center gap-3">
	<Switch {id} checked={checked ?? false} onCheckedChange={(value) => (checked = value)} />
	<Label for={id} class="font-medium">{name}</Label>
</div>
