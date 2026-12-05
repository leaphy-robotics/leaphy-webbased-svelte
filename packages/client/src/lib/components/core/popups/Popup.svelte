<script lang="ts">
import { Dialog as DialogPrimitive } from "bits-ui";
import { setContext, tick } from "svelte";
import type { PopupState } from "$state/popup.svelte";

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

function onWindowKeydown(event: KeyboardEvent) {
	if (event.key !== "Escape" || !popup.dismissible) return;
	if (!content?.contains(document.activeElement)) return;
	event.stopPropagation();
	popup.close();
}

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
		onkeydown={onWindowKeydown}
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
				escapeKeydownBehavior={popup.dismissible ? "close" : "ignore"}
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
