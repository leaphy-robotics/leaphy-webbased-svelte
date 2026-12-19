/** Shared test helpers: a valid request. */
import type { TurnRequest } from "./protocol.ts";

export function validRequest(): TurnRequest {
	return {
		session: "abc123",
		context: {
			locale: "en",
			robot: { id: "l_original", name: "Leaphy Original" },
			connected: false,
			program: "when start\n  forever\n    move(100)",
			variables: ["speed"],
			wiring: "",
			warnings: [],
			catalog: "move(speed)",
			extensions: [
				{ id: "ultrasonic", name: "Ultrasonic", state: "available" },
			],
			animations: [
				{
					id: "loop",
					title: "How loops work",
					parts: ["It starts.", "It runs.", "It goes round."],
					folded: true,
				},
			],
			labels: {
				upload: "Upload to robot",
				connect: "Connect robot",
				save: "Save",
				saveAs: "Save as ...",
				projects: "My projects",
				open: "Open",
				undo: "Undo",
				output: "Show output on screen",
				tips: "Tips",
				drivers: "How to install drivers?",
				examples: "Examples",
				addExtension: "Add extension",
				bluetoothConnect: "Connect to robot",
				bluetoothOpen: "Open remote control",
			},
			plan: {
				title: "Drive",
				steps: [
					{ title: "Wire", task: "Plug it in.", check: "self", done: true },
					{
						title: "Blocks",
						task: "Add the blocks.",
						check: "blocks",
						done: false,
					},
				],
			},
		},
		messages: [{ role: "user", content: "hello" }],
	};
}
