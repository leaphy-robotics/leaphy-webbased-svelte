import { arduino } from "@leaphy-robotics/leaphy-blocks";
import { layoutComponents } from "@leaphy-robotics/schemas";
import { locale } from "svelte-i18n";
import EmbedSidePanel from "$components/core/sidepanel/EmbedSidePanel.svelte";
import { encodeSvg, handleSignal, SIGNALS } from "$domain/embed/signals";
import { describeProgram } from "$domain/helprobot/pseudocode/serialize";
import AppState, { Screen } from "./app.svelte";
import BlocklyState from "./blockly.svelte";
import { track } from "./utils";
import WorkspaceState, { Mode } from "./workspace.svelte";

interface Exports {
	workspace: boolean;
	workspaceSvg: boolean;
	circuit: boolean;
	pseudo: boolean;
}

class EmbedState {
	isEmbedded = $state(false);
	action = $state(null);
	sidebar = $state(null);

	exports: Exports = null;
	previousUpdate: NodeJS.Timeout | null = null;

	/** Returns null if the board has no circuit, as only Nano boards do. */
	async getCircuit() {
		if (!arduino.builder) return null;

		const canvas = document.createElement("canvas");
		await layoutComponents(canvas, arduino.builder);
		return canvas.toDataURL();
	}

	queueUpdate(countdown = 1000) {
		if (!this.exports) return;
		if (this.previousUpdate !== null) {
			clearTimeout(this.previousUpdate);
		}

		this.previousUpdate = setTimeout(async () => {
			let data: Record<string, string | null> = {};

			if (this.exports.workspace) data.workspace = WorkspaceState.serialize();
			if (this.exports.pseudo)
				data.pseudo = describeProgram(BlocklyState.workspace);
			if (this.exports.workspaceSvg) {
				const svg = BlocklyState.getSvg();
				data.workspaceSvg = svg && encodeSvg(svg);
			}
			if (this.exports.circuit) data.circuit = await this.getCircuit();

			parent.postMessage(
				{
					type: "change",
					content: data,
				},
				"*",
			);
		}, countdown);
	}

	constructor() {
		$effect.root(() => {
			$effect(() => {
				BlocklyState.workspace?.addChangeListener?.(() => {
					this.queueUpdate();
				});
			});
		});
	}

	setupEmbedApi() {
		const queryParams = new URLSearchParams(window.location.search);
		const embed = queryParams.get("embed");
		if (!embed) return;

		this.isEmbedded = true;

		// Requests are answered one at a time, in the order they came
		let signals = Promise.resolve();
		window.addEventListener("message", (event) => {
			const data = event.data;
			if (
				data &&
				typeof data === "object" &&
				SIGNALS.includes(data.type) &&
				event.source
			) {
				const source = event.source as Window;
				const id = typeof data.id === "string" ? data.id : "";
				signals = signals.then(async () => {
					const result = await handleSignal(data);
					source.postMessage({ type: "result", id, ...result }, "*");
				});
				return;
			}

			if (event.data.type === "open") {
				WorkspaceState.open(event.data.name, event.data.content);
				AppState.Screen = Screen.WORKSPACE;

				locale.set(event.data.locale || "en");
				this.action = event.data.action;
				this.exports = event.data.exports;
			}

			if (event.data.type === "sidebar") {
				this.sidebar = event.data.url;
				WorkspaceState.SidePanel = EmbedSidePanel;
			}
		});
		parent.postMessage({ type: "ready" }, "*");
	}

	callAction() {
		if (!("parent" in window)) return;

		this.queueUpdate(0);
		parent.postMessage(
			{
				type: "action",
			},
			"*",
		);
	}
}

export default new EmbedState();
