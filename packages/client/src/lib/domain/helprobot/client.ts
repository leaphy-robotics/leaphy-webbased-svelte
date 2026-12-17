/**
 * Talks to the help robot server. The browser never holds an AI key: it sends
 * the conversation to Leaphy's server and reads the answer as it streams in.
 */
import type {
	TurnErrorCode,
	TurnEvent,
	TurnRequest,
} from "@leaphy-robotics/help-server/protocol";
import { SseParser } from "@leaphy-robotics/help-server/sse";

const BASE_URL: string =
	import.meta.env.VITE_HELP_ROBOT_URL ?? import.meta.env.VITE_BACKEND_URL;

export class TurnError extends Error {
	constructor(public code: TurnErrorCode) {
		super(code);
	}
}

/** Sends one turn and yields what comes back, piece by piece. */
export async function* streamTurn(
	request: TurnRequest,
	signal: AbortSignal,
): AsyncGenerator<TurnEvent> {
	let response: Response;
	try {
		response = await fetch(`${BASE_URL}/help/turn`, {
			method: "POST",
			headers: { "content-type": "application/json" },
			body: JSON.stringify(request),
			signal,
		});
	} catch (error) {
		if (signal.aborted) throw error;
		throw new TurnError("unavailable");
	}

	if (response.status === 429) throw new TurnError("rate_limited");
	if (response.status === 400) throw new TurnError("bad_request");
	if (!response.ok || !response.body) throw new TurnError("unavailable");

	const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
	const parser = new SseParser();
	let finished = false;

	while (!finished) {
		const { value, done } = await reader.read();
		if (done) break;

		for (const data of parser.push(value)) {
			let event: TurnEvent;
			try {
				event = JSON.parse(data);
			} catch {
				continue;
			}
			if (event.type === "error") throw new TurnError(event.code);
			yield event;
			if (event.type === "done") finished = true;
		}
	}

	// A stream that stops without saying it is done was cut off
	if (!finished) throw new TurnError("unavailable");
}
