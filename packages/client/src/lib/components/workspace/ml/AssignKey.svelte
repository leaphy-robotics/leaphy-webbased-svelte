<script lang="ts">
import {
	type Class,
	ml,
} from "@leaphy-robotics/leaphy-blocks/src/categories/ml";
import { _ } from "svelte-i18n";

interface Props {
	classData: Class;
}
let { classData }: Props = $props();

let binding = $state(false);
let key = $state<string>(classData.key);

function assign() {
	binding = true;
}

function onKey(e: KeyboardEvent) {
	if (!binding) return;

	key = e.code;
	ml.classes.setKey(classData.id, e.code);
	binding = false;
}

function abort() {
	if (!binding) return;

	binding = false;
}

function getKeyLabel(key: string): [string, Record<string, string>] | [string] {
	if (!key) return ["UNASSIGNED"];
	if (key.startsWith("Key")) {
		return ["KEY", { key: key.slice(3) }];
	}
	if (key.startsWith("Digit")) {
		return ["DIGIT", { key: key.slice(5) }];
	}

	return [key.toUpperCase()];
}

let label = $derived(getKeyLabel(key));
let translation = $derived(label[0]);
let values = $derived(label[1]);
</script>

<svelte:document onkeyup={onKey} onmousedown={abort} />
<button
	onclick={assign}
	class="keycap {binding ? 'binding' : key ? '' : 'empty'}"
	aria-label={$_("ML_ASSIGN_KEY", { values: { name: classData.name } })}
>{binding ? $_("PRESS_ANY_KEY") : $_(translation, { values, default: key })}</button>

<style>
	/* Looks like the key it stands for: a keycap with a solid bottom edge. */
	.keycap {
		min-width: 96px;
		height: 40px;
		padding: 0 12px;
		border-radius: 10px;
		border: 2px solid var(--key-edge);
		background: var(--raised);
		box-shadow: 0 var(--key-depth) 0 0 var(--key-edge);
		font-family: ui-monospace, Menlo, Consolas, monospace;
		font-size: 14px;
		font-weight: 600;
		cursor: pointer;
		transition:
			transform 150ms ease-out,
			box-shadow 150ms ease-out,
			border-color 150ms ease-out;
	}
	.keycap:hover {
		border-color: var(--key-edge-hover);
		box-shadow: 0 var(--key-depth) 0 0 var(--key-edge-hover);
	}
	.keycap:active {
		transform: translateY(var(--key-depth));
		box-shadow: none;
	}
	.keycap:focus-visible {
		outline: 3px solid var(--ring);
		outline-offset: 2px;
	}
	.keycap.empty {
		border-style: dashed;
		border-color: var(--primary);
		box-shadow: none;
		color: var(--primary);
		font-family: var(--font-sans);
	}
	.keycap.binding {
		border-color: var(--primary);
		box-shadow: 0 var(--key-depth) 0 0 var(--dominant-press);
		color: var(--primary);
		font-family: var(--font-sans);
		animation: blink 1s ease-in-out infinite;
	}
	@keyframes blink {
		50% {
			border-color: var(--line);
		}
	}
</style>
