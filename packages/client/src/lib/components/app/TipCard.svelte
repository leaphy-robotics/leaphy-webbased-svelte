<script lang="ts">
import {
	faLightbulb,
	type IconDefinition,
} from "@fortawesome/free-solid-svg-icons";
import { Icon } from "$lib/components/ui/icon/index.js";

interface Props {
	title: string;
	text: string;
	icon?: IconDefinition;
}
const { title, text, icon = faLightbulb }: Props = $props();
</script>

<div class="flex gap-3 rounded-2xl border border-line bg-surface p-4 text-left">
	<span class="grid size-8 shrink-0 place-items-center rounded-xl bg-raised text-dominant"><Icon {icon} /></span>
	<div class="flex flex-col gap-1">
		<div class="font-semibold">{title}</div>
		<div class="text-[14px] leading-relaxed text-muted-foreground">{text}</div>
	</div>
</div>
