<script lang="ts">
import { Dialog as DialogPrimitive } from "bits-ui";
import { setContext, tick } from "svelte";
import PopupsState, { type PopupState } from "$state/popup.svelte";

interface Props {
	state: PopupState;
}
const { state: popup }: Props = $props();

setContext("state", popup);

let content = $state<HTMLElement | null>(null);
const titleId = `popup-title-${popup.id}`;

// Every popup gets an accessible name from its first heading.
$effect(() => {
	if (!content) return;
	tick().then(() => {
		const heading = content?.querySelector("h1, h2, h3, [data-popup-title]");
		if (heading && !heading.id) heading.id = titleId;
	});
});

// Tool windows take focus when they open (modals get this from the dialog),
// and give it back to what was focused before when they close.
$effect(() => {
	if (!content || !popup.allowInteraction) return;
	const previous = document.activeElement as HTMLElement | null;
	content.focus({ preventScroll: true });
	return () => {
		if (previous?.isConnected) previous.focus({ preventScroll: true });
	};
});

/** Things that use Escape themselves: Escape belongs to them while focus is inside. */
const ESCAPE_OWNERS = [
	"input",
	"textarea",
	"select",
	"[contenteditable]:not([contenteditable='false'])",
	"[role='menu']",
	"[role='menubar']",
	"[role='listbox']",
	"[role='combobox']",
	".monaco-editor",
	".blocklyWidgetDiv",
	".blocklyDropDownDiv",
].join(",");

/** A menu, select or popover that is open right now (tooltips don't count). */
const OPEN_LAYER =
	"[data-bits-floating-content-wrapper]:not(:has([data-tooltip-content]))";

function isShown(selector: string) {
	const element = document.querySelector<HTMLElement>(selector);
	return !!element && getComputedStyle(element).display !== "none";
}

function escapeIsTaken() {
	// An open menu, select or popover closes first
	if (document.querySelector(OPEN_LAYER)) return true;
	// So does Blockly's field editor or dropdown
	if (isShown(".blocklyWidgetDiv") || isShown(".blocklyDropDownDiv"))
		return true;

	// Typing somewhere outside this popup: Escape is for that field, not for the window
	const active = document.activeElement;
	if (!active || content?.contains(active)) return false;
	return !!active.closest(ESCAPE_OWNERS);
}

// Escape closes the top-most popup, wherever the focus is. Modals handle it here too
// instead of in the dialog primitive: there only the top-most escape layer reacts, and a
// tooltip on a focused button counts as one, so the first Escape could go to the tooltip.
function onWindowKeydown(event: KeyboardEvent) {
	if (event.key !== "Escape" || event.isComposing) return;
	if (PopupsState.escapeTarget !== popup || !popup.dismissible) return;
	if (escapeIsTaken()) return;
	popup.close();
}

// Capture phase: we look before a menu or Blockly's editor reacts to the same key press,
// so "is something else open?" is still answered for the moment the key went down.
$effect(() => {
	window.addEventListener("keydown", onWindowKeydown, true);
	return () => window.removeEventListener("keydown", onWindowKeydown, true);
});

const positionStyle = $derived(
	`left: calc(50% + ${popup.position.x}px); top: calc(50% + ${popup.position.y}px); translate: ${popup.anchor};`,
);
const surface =
	"border-line bg-raised text-foreground shadow-modal outline-none";
</script>

{#if popup.allowInteraction}
	<!-- A tool window: stays open while you keep working in the editor. -->
	<div
		bind:this={content}
		role="dialog"
		aria-modal="false"
		aria-labelledby={titleId}
		tabindex="-1"
		class="fixed z-[99990] rounded-2xl border {surface} {popup.allowOverflow ? 'overflow-visible' : 'overflow-hidden'}"
		style={positionStyle}
		onpointerdowncapture={() => popup.activate()}
		onfocusin={() => popup.activate()}
	>
		<popup.component {...popup.data} />
	</div>
{:else}
	<DialogPrimitive.Root
		open={true}
		onOpenChange={(open) => {
			if (!open) popup.close();
		}}
	>
		<DialogPrimitive.Portal>
			<DialogPrimitive.Overlay
				class="fixed inset-0 z-[100001] bg-(--overlay) duration-150 data-open:animate-in data-open:fade-in-0 data-closed:animate-out data-closed:fade-out-0"
			/>
			<DialogPrimitive.Content
				bind:ref={content}
				aria-labelledby={titleId}
				interactOutsideBehavior="ignore"
				escapeKeydownBehavior="ignore"
				class={popup.fullscreen
					? "fixed inset-0 z-[100002] overflow-auto bg-background text-foreground outline-none"
					: `fixed z-[100002] max-h-[calc(100vh-32px)] max-w-[calc(100vw-32px)] rounded-(--radius-dialog) border-2 ${surface} ${popup.allowOverflow ? "overflow-visible" : "overflow-auto"} duration-150 data-open:animate-in data-open:fade-in-0 data-open:zoom-in-[0.98]`}
				style={popup.fullscreen ? undefined : positionStyle}
			>
				<popup.component {...popup.data} />
			</DialogPrimitive.Content>
		</DialogPrimitive.Portal>
	</DialogPrimitive.Root>
{/if}
