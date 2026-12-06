<script lang="ts">
import * as monaco from "monaco-editor";
import { onMount } from "svelte";
import AppState, { Theme } from "$state/app.svelte";
import { track } from "$state/utils";

interface Props {
	value: string;
	language: string;
	editable?: boolean;
	editor?: monaco.editor.IStandaloneCodeEditor;
}
let {
	value = $bindable(""),
	editor = $bindable(),
	editable = true,
	language,
}: Props = $props();

// Editor colours that sit with the app palette (DESIGN.md section 4).
monaco.editor.defineTheme("leaphy-light", {
	base: "vs",
	inherit: true,
	rules: [],
	colors: {
		"editor.background": "#ffffff",
		"editor.foreground": "#1f3642",
		"editorLineNumber.foreground": "#9aa5aa",
		"editorLineNumber.activeForeground": "#1f3642",
		"editor.lineHighlightBackground": "#f1f1f1",
		"editor.selectionBackground": "#06778f33",
		"editorCursor.foreground": "#06778f",
		"editorGutter.background": "#ffffff",
	},
});
monaco.editor.defineTheme("leaphy-dark", {
	base: "vs-dark",
	inherit: true,
	rules: [],
	colors: {
		"editor.background": "#203843",
		"editor.foreground": "#f3ede1",
		"editorLineNumber.foreground": "#5f7480",
		"editorLineNumber.activeForeground": "#f3ede1",
		"editor.lineHighlightBackground": "#273f4b",
		"editor.selectionBackground": "#1a8ba555",
		"editorCursor.foreground": "#4cc0c3",
		"editorGutter.background": "#203843",
	},
});

const themeName = () =>
	AppState.theme === Theme.DARK ? "leaphy-dark" : "leaphy-light";

let element: HTMLDivElement;
onMount(() => {
	editor = monaco.editor.create(element, {
		theme: themeName(),
		language,
		fontFamily: "ui-monospace, 'SF Mono', Menlo, Consolas, monospace",
		fontSize: 14,
		lineHeight: 22,
		padding: { top: 16 },
		minimap: { enabled: false },
		scrollBeyondLastLine: false,
		value: value as string,
		automaticLayout: true,
		readOnly: !editable,
	});
	editor.getModel().onDidChangeContent(() => {
		if (value === editor.getValue()) return;

		value = editor.getValue();
	});
});

$effect(() => {
	monaco.editor.setTheme(themeName());
});

$effect(() => {
	track(value);

	if (editor.getValue() === value) return;
	editor.getModel().setValue(value);
});
</script>

<div class="w-full h-full" bind:this={element}></div>
