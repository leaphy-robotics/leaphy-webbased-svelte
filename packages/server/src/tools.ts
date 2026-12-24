/**
 * The things the help robot can show or do besides writing text. The server only
 * describes them to the model; the client carries them out, because checking
 * blocks and working out wiring needs the real editor. Every result comes back
 * to the model as a tool message, so it can correct itself before the student
 * sees a mistake.
 */

export interface ToolDefinition {
	name: string;
	description: string;
	/** JSON schema of the arguments */
	parameters: Record<string, unknown>;
}

const object = (
	properties: Record<string, unknown>,
	required: string[] = Object.keys(properties),
) => ({ type: "object", properties, required, additionalProperties: false });

export const toolDefinitions: ToolDefinition[] = [
	{
		name: "show_blocks",
		description:
			"Show real EasyBloqs blocks in the chat, drawn exactly like in the editor. Write them in pseudocode (see the pseudocode rules). Use ___ for a gap the student fills in themselves. The blocks are checked before they are shown: if the result is an error, fix the pseudocode and call this again without telling the student about the mistake. Keep snippets small: the few blocks this moment is about, never a whole working program.",
		parameters: object({
			code: {
				type: "string",
				description:
					"The blocks, in pseudocode. Only blocks from the list of available blocks.",
			},
		}),
	},
	{
		name: "show_wiring",
		description:
			"Show a wiring diagram for the student's own board: which connector each part goes into. Two ways. With code: pass the pseudocode of the blocks that use the part (for example the sensor's read block with its pins filled in) and EasyBloqs works the wiring out from them; a part goes on the connector of the pin in its block, and a distance sensor block with both pins on DEFAULT goes on the I2C add-on's own connector, or on A3 and A2 when there is no add-on. With circuit: write the diagram yourself, one statement per line, using the parts and connector names from the list of parts that can be drawn. Use circuit when the blocks give no diagram or the part has no block yet. Leave both empty to show the wiring of the student's current program. The diagram appears at its [[show]] spot in your text, so lead into it and say what to do after it. Never tell the student you can't draw something before you have tried circuit.",
		parameters: object(
			{
				code: {
					type: "string",
					description: "Pseudocode of the blocks whose parts should be wired.",
				},
				circuit: {
					type: "string",
					description:
						"The diagram written out, for example:\npart led is rgb-flitz\ncable board:D11 <-> led:R, board:D10 <-> led:G, board:D9 <-> led:B, board:D8 <-> led:GND",
				},
			},
			[],
		),
	},
	{
		name: "show_animation",
		description:
			'Play a "how it works" animation for a sensor or a programming idea, followed by three short steps that you write for this student: their robot, their pin numbers, their variable names. Only ids from the list of animations.',
		parameters: object({
			id: {
				type: "string",
				description: "The animation id from the list of animations",
			},
			steps: {
				type: "array",
				items: { type: "string" },
				minItems: 3,
				maxItems: 3,
				description:
					"Exactly three short sentences, in the student's language, that walk through what happens in their own program",
			},
		}),
	},
	{
		name: "suggest_extension",
		description:
			"Show a card that lets the student add an extension (extra blocks such as lists, or Bluetooth for steering the robot from the keyboard). Use it for extensions whose state is available or needs_board. For needs_board the card asks the student which board is in their robot, because the same robot can hold different boards: say that it depends on the board inside, never that their robot can't do it.",
		parameters: object({
			id: {
				type: "string",
				description: "The extension id from the list of extensions",
			},
		}),
	},
	{
		name: "suggest_replies",
		description:
			"Offer up to three short replies as buttons under your message: likely answers to your question or sensible next questions, in the student's own voice and language. The student can always type something else. Call this last, once, at the end of most messages.",
		parameters: object({
			replies: {
				type: "array",
				items: { type: "string" },
				minItems: 1,
				maxItems: 3,
				description: "Short replies, at most about 6 words each",
			},
		}),
	},
	{
		name: "set_plan",
		description:
			"Start a guided project, or change the rest of the current one. The app turns the plan into a guide: it shows one step at a time with its task pinned on top, and asks you for each step when the student gets there. Give the steps from the current step onwards; steps that are already done stay as they are. Use 3 to 7 small steps. Call it again whenever the student's choices change what comes next (another sensor, another pin, a step that turns out done or too big). Pass no steps to stop the project.",
		parameters: object({
			title: {
				type: "string",
				description: "Short name of the project, in the student's language",
			},
			steps: {
				type: "array",
				maxItems: 8,
				items: object({
					title: {
						type: "string",
						description: "The step in a few words",
					},
					task: {
						type: "string",
						description:
							"What the student does themselves in this step, written to them in one sentence: plug something in, or put blocks in their program. It must change their robot or their program. Watching or reading is never a task.",
					},
					check: {
						type: "string",
						enum: ["blocks", "self"],
						description:
							"blocks: you check their program when they press Check my blocks. self: they press I did this (plugging in, uploading, trying it on the robot).",
					},
				}),
			},
		}),
	},
	{
		name: "complete_step",
		description:
			"Mark the current step of the guided project as done. Call this when the student pressed Check my blocks and their program does what the step asks, in any correct way, or when it is clear from the conversation that the step is finished. The student gets a small celebration. The result tells you the next step, which you then introduce.",
		parameters: object({}),
	},
];
