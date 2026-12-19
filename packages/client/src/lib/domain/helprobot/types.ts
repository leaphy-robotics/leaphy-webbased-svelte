import type {
	Plan,
	TurnErrorCode,
} from "@leaphy-robotics/help-server/protocol";
import type { SnippetState } from "./pseudocode/parse";

/** One thing in a chat message: words, or something the help robot shows. */
export type Part =
	| { kind: "text"; text: string }
	| { kind: "blocks"; state: SnippetState }
	| { kind: "wiring"; circuit: string }
	| { kind: "animation"; id: string; steps: string[] }
	| { kind: "extension"; id: string }
	/** A finished step of a guided project, or the whole project when final */
	| { kind: "celebration"; step: string; final: boolean };

export interface Entry {
	id: number;
	from: "student" | "robot";
	parts: Part[];
	/** The step of the guided project this belongs to, if it was said during one */
	step?: number;
	/** Set when the answer could not be finished */
	error?: TurnErrorCode;
}

export type { Plan };
