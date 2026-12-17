<script lang="ts">
/**
 * Offers an extension the student needs for what they want to build. Some only
 * run on the Nano ESP32, and the same robot can hold either board, so the card
 * asks which one the student has instead of deciding for them.
 */
import {
	faCheck,
	faMicrochip,
	faPlus,
	faPuzzlePiece,
} from "@fortawesome/free-solid-svg-icons";
import { _ } from "svelte-i18n";
import Extensions, { extensions } from "$domain/blockly/extensions.svelte";
import { inFilter, robots } from "$domain/robots";
import { Button } from "$lib/components/ui/button/index.js";
import { Icon } from "$lib/components/ui/icon/index.js";
import HelpRobot from "$state/helprobot.svelte";
import SerialState from "$state/serial.svelte";

interface Props {
	id: string;
}
const { id }: Props = $props();

const extension = $derived(extensions.find((extension) => extension.id === id));
const added = $derived(Extensions.enabled.includes(id));
// The same board the editor's own extension list goes by
const board = $derived(SerialState.board || robots.l_nano);
const runsHere = $derived(!!extension && inFilter(board, extension.boards));
const other = robots.l_nano_esp32;

const button =
	"h-auto min-h-9 max-w-full self-start whitespace-normal py-1.5 text-left leading-snug";

/** Adds the extension, and the help robot carries on with what the student wanted it for. */
function add() {
	if (!extension || Extensions.enabled.includes(id)) return;
	Extensions.toggle(id);
	HelpRobot.extensionAdded($_(extension.name));
}

function hasOtherBoard() {
	SerialState.board = other;
	add();
}
</script>

{#if extension}
	<section class="flex items-start gap-3 rounded-xl border border-line bg-raised p-3" data-testid="helprobot-extension">
		<span class="grid size-8 shrink-0 place-items-center rounded-lg bg-surface text-dominant"><Icon icon={faPuzzlePiece} /></span>
		<div class="flex min-w-0 flex-1 flex-col gap-2">
			<div>
				<h4 class="m-0 text-[15px] font-semibold">{$_(extension.name)}</h4>
				<p class="m-0 text-sm text-muted-foreground">{$_(extension.description)}</p>
			</div>
			{#if added}
				<p class="m-0 flex items-center gap-1.5 text-sm font-semibold text-success" role="status">
					<Icon icon={faCheck} class="size-3.5" />{$_("HELPROBOT_EXTENSION_ADDED")}
				</p>
			{:else if runsHere}
				<Button size="sm" class={button} onclick={add}>
					<Icon icon={faPlus} />{$_("HELPROBOT_EXTENSION_ADD")}
				</Button>
			{:else}
				<p class="m-0 text-[14px]">{$_("HELPROBOT_EXTENSION_NEEDS_BOARD", { values: { board: other.name } })}</p>
				<div class="flex flex-wrap gap-2">
					<Button size="sm" class={button} onclick={hasOtherBoard}>
						<Icon icon={faMicrochip} />{$_("HELPROBOT_EXTENSION_HAS_BOARD", { values: { board: other.name } })}
					</Button>
					<Button variant="outline" size="sm" class={button} disabled={HelpRobot.busy} onclick={() => HelpRobot.ask($_("HELPROBOT_EXTENSION_OTHER_BOARD"))}>
						{$_("HELPROBOT_EXTENSION_OTHER_BOARD_SHORT")}
					</Button>
				</div>
			{/if}
		</div>
	</section>
{/if}
