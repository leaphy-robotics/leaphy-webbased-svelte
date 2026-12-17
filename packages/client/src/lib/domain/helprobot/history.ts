/**
 * Keeps a long conversation within what the server accepts. The oldest messages
 * go first: the program, the wiring and the guide are sent fresh with every
 * turn, so what is lost is only small talk about steps long finished.
 */
import type { ChatMessage } from "@leaphy-robotics/help-server/protocol";

/** The server takes 80 messages; one answer can still add a few rounds to this */
const MAX_MESSAGES = 60;
const KEEP_MESSAGES = 30;
/** Characters, well below the server's limit on the whole request */
const MAX_SIZE = 120_000;
const KEEP_SIZE = 60_000;

/** Starts the messages the app adds itself when an answer has a hole in it */
export const APP_NOTE = "[From the app:";

const size = (message: ChatMessage) =>
	message.content.length +
	("toolCalls" in message && message.toolCalls
		? JSON.stringify(message.toolCalls).length
		: 0);

/** A place to start: something the student said. Tool results can't be cut off from their call. */
const canStart = (message: ChatMessage) =>
	message.role === "user" && !message.content.startsWith(APP_NOTE);

/**
 * Where the part that is sent should start, given where it started last time.
 * It stays put until the limit is reached and then skips a good part at once:
 * moving it up with every message would make the provider read everything anew.
 */
export function windowStart(history: ChatMessage[], start: number): number {
	const total = (from: number) =>
		history.slice(from).reduce((sum, message) => sum + size(message), 0);
	if (history.length - start <= MAX_MESSAGES && total(start) <= MAX_SIZE)
		return start;

	const last = history.findLastIndex(canStart);
	for (let i = start + 1; i < last; i++) {
		if (
			canStart(history[i]) &&
			history.length - i <= KEEP_MESSAGES &&
			total(i) <= KEEP_SIZE
		)
			return i;
	}
	// Even the last question alone is long: there is nothing left to leave out
	return Math.max(start, last);
}
