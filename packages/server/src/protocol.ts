/**
 * The contract between the EasyBloqs client and the help robot server. This file
 * has no imports, so both sides can share it as plain types.
 *
 * The server owns the teacher (system prompt, tool definitions, model and key).
 * The client owns everything that needs the real editor: it describes what is on
 * the student's screen (HelpContext) and runs the tools the model calls, because
 * checking blocks and working out wiring takes Blockly and the code generator.
 * One turn is one POST: the client sends the conversation so far, the server
 * streams back the model's next message as TurnEvents.
 */

export type Locale = "en" | "nl" | "ua";

/** What the student has on screen right now, described by the client. */
export interface HelpContext {
	locale: Locale;
	robot: { id: string; name: string };
	/** The board inside the robot, when the app knows it (detected or chosen by the student) */
	board?: string;
	/** Whether a board is plugged in and connected over USB */
	connected: boolean;
	/** The student's blocks, in help robot pseudocode */
	program: string;
	/** What changed in the program since the previous turn, as a line diff */
	programChanges?: string;
	/** Names of the student's variables */
	variables: string[];
	/** How the parts used by the program connect to the board, in circuit text. Empty when unknown. */
	wiring: string;
	/** Problems the editor itself already flags, such as two blocks claiming one pin */
	warnings: string[];
	/** Every block the student can use, in pseudocode signature form */
	catalog: string;
	extensions: ExtensionInfo[];
	/** "How it works" animations the client can play */
	animations: AnimationInfo[];
	/** The words on the app's own buttons and menus, in the student's language */
	labels: AppLabels;
	/** How the last upload went, when the student tried one since opening the page */
	upload?: UploadInfo;
	/** The guided project the student is working through, if any */
	plan?: Plan;
}

/** Only what the help robot needs to send a student to the right button */
export interface AppLabels {
	upload: string;
	connect: string;
	save: string;
	saveAs: string;
	projects: string;
	open: string;
	undo: string;
	output: string;
	tips: string;
	drivers: string;
	examples: string;
	addExtension: string;
	bluetoothConnect: string;
	bluetoothOpen: string;
}

export interface UploadInfo {
	ok: boolean;
	/** Whether the program is still the one that was uploaded */
	current: boolean;
	/** Where it went wrong: choosing a robot, building the program, reaching the server, or sending it */
	failedAt?: "connect" | "build" | "offline" | "send";
	/** The technical message and the last lines of the upload log. For the model, not for the student. */
	log?: string;
}

export interface ExtensionInfo {
	id: string;
	name: string;
	/** What it adds, in the app's own words */
	description?: string;
	/**
	 * enabled: already added. available: can be added. needs_board: only runs on
	 * another board than the one the robot has, or is assumed to have. The same
	 * robot can hold different boards, so this is about the board, never the robot.
	 */
	state: "enabled" | "available" | "needs_board";
	/** For needs_board: the board that can run it */
	needsBoard?: string;
}

export interface AnimationInfo {
	id: string;
	title: string;
	/** What the three parts of the animation show, in order */
	parts: string[];
	/** A simple idea: the chat keeps the animation behind a button, so the words must explain it */
	folded: boolean;
}

export interface PlanStep {
	title: string;
	/** What the student does themselves in this step, written to them */
	task: string;
	/** blocks: the help robot checks the program. self: the student says when it's done (wiring, uploading). */
	check: "blocks" | "self";
	done: boolean;
}

export interface Plan {
	title: string;
	steps: PlanStep[];
}

export interface ToolCall {
	id: string;
	name: string;
	args: Record<string, unknown>;
}

export type ChatMessage =
	| { role: "user"; content: string }
	| { role: "assistant"; content: string; toolCalls?: ToolCall[] }
	| { role: "tool"; toolCallId: string; name: string; content: string };

export interface TurnRequest {
	/** Random id for this page load. Not tied to a person; only used for fair-use limits and anonymous counts. */
	session: string;
	context: HelpContext;
	messages: ChatMessage[];
}

export type TurnErrorCode = "rate_limited" | "unavailable" | "bad_request";

/** Sent as server-sent events: one JSON object per `data:` line. */
export type TurnEvent =
	| { type: "text"; delta: string }
	| { type: "tool_call"; call: ToolCall }
	| { type: "done" }
	| { type: "error"; code: TurnErrorCode };

/** Names of the tools the model can call. The client implements each one. */
export const TOOL_NAMES = [
	"show_blocks",
	"show_wiring",
	"show_animation",
	"suggest_extension",
	"suggest_replies",
	"set_plan",
	"complete_step",
] as const;
export type ToolName = (typeof TOOL_NAMES)[number];
