/** Anonymous per-turn signals. No message text, no IPs, hashed session id. */
import { createHash } from "node:crypto";
import type { TurnRequest } from "./protocol.ts";

export function hashSession(session: string): string {
	return createHash("sha256").update(session).digest("hex").slice(0, 8);
}

export interface TurnSignal {
	request: TurnRequest;
	tools: string[];
	ms: number;
	error?: string;
}

export function turnLogLine(signal: TurnSignal, now = new Date()): string {
	const steps = signal.request.context.plan?.steps ?? [];
	return JSON.stringify({
		t: now.toISOString(),
		session: hashSession(signal.request.session),
		turn: signal.request.messages.length,
		tools: signal.tools,
		planSteps: steps.length,
		planDone: steps.filter((s) => s.done).length,
		ms: signal.ms,
		...(signal.error ? { error: signal.error } : {}),
	});
}

export function logTurn(
	signal: TurnSignal,
	write: (line: string) => void = (l) => console.log(l),
): void {
	write(turnLogLine(signal));
}
