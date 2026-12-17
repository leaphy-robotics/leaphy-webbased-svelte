/**
 * The model call: Mistral chat completions (OpenAI compatible), streamed.
 * Turns protocol messages into the API shape, parses the upstream SSE and
 * yields TurnEvents. The server never runs tools: each complete tool call is
 * forwarded to the client.
 */
import type { Config } from "./config.ts";
import { buildSystemPrompt } from "./prompt.ts";
import type { ToolCall, TurnEvent, TurnRequest } from "./protocol.ts";
import { TOOL_NAMES } from "./protocol.ts";
import { SseParser } from "./sse.ts";
import { toolDefinitions } from "./tools.ts";

type ApiMessage =
	| { role: "system" | "user"; content: string }
	| {
			role: "assistant";
			content: string;
			tool_calls?: {
				id: string;
				type: "function";
				function: { name: string; arguments: string };
			}[];
	  }
	| { role: "tool"; tool_call_id: string; name: string; content: string };

/** System prompt first, then the conversation in API shape. */
export function mapMessages(request: TurnRequest): ApiMessage[] {
	const out: ApiMessage[] = [
		{ role: "system", content: buildSystemPrompt(request.context) },
	];
	for (const m of request.messages) {
		if (m.role === "user") {
			// The client doesn't ask the model to react to tools that only show
			// something, so a student message can directly follow a tool result.
			// Mistral wants an assistant message in between.
			if (out.at(-1)?.role === "tool")
				out.push({ role: "assistant", content: "(shown to the student)" });
			out.push({ role: "user", content: m.content });
		} else if (m.role === "assistant") {
			const msg: ApiMessage = { role: "assistant", content: m.content };
			if (m.toolCalls?.length) {
				msg.tool_calls = m.toolCalls.map((c) => ({
					id: c.id,
					type: "function",
					function: { name: c.name, arguments: JSON.stringify(c.args) },
				}));
			}
			out.push(msg);
		} else {
			out.push({
				role: "tool",
				tool_call_id: m.toolCallId,
				name: m.name,
				content: m.content,
			});
		}
	}
	return out;
}

export function buildRequestBody(config: Config, request: TurnRequest) {
	return {
		model: config.model,
		messages: mapMessages(request),
		tools: toolDefinitions.map((t) => ({
			type: "function",
			function: {
				name: t.name,
				description: t.description,
				parameters: t.parameters,
			},
		})),
		tool_choice: "auto",
		stream: true,
		temperature: 0.3,
		// GLM-5.3 always thinks first, and that thinking counts towards the limit
		reasoning_effort: config.reasoningEffort,
		max_tokens: config.maxTokens,
	};
}

const ALPHABET = "abcdefghijklmnopqrstuvwxyz0123456789";
function fallbackId(): string {
	let id = "";
	for (let i = 0; i < 9; i++) {
		id += ALPHABET[Math.floor(Math.random() * ALPHABET.length)];
	}
	return id;
}

interface PartialCall {
	id?: string;
	name: string;
	args: string;
}

/** Turns the upstream `data:` payloads into TurnEvents, one payload at a time. */
export class ChatStreamState {
	private calls = new Map<number, PartialCall>();
	private lastIndex = -1;

	/** Text events for one payload. Tool calls are held back until finish(). */
	handle(payload: string): TurnEvent[] {
		if (payload.trim() === "[DONE]") return [];
		let chunk: unknown;
		try {
			chunk = JSON.parse(payload);
		} catch {
			return [];
		}
		const choice = (chunk as { choices?: unknown[] })?.choices?.[0] as
			| { delta?: Record<string, unknown> }
			| undefined;
		const delta = choice?.delta;
		if (!delta) return [];

		const events: TurnEvent[] = [];
		const text = contentText(delta.content);
		if (text) events.push({ type: "text", delta: text });
		if (Array.isArray(delta.tool_calls)) {
			for (const tc of delta.tool_calls) this.addToolCall(tc);
		}
		return events;
	}

	private addToolCall(tc: unknown): void {
		if (typeof tc !== "object" || tc === null) return;
		const t = tc as {
			index?: unknown;
			id?: unknown;
			function?: { name?: unknown; arguments?: unknown };
		};
		// Some providers omit `index`: a new id starts a new call, otherwise continue the last one.
		let index: number;
		if (typeof t.index === "number") index = t.index;
		else if (typeof t.id === "string" && !this.hasId(t.id)) {
			index = this.lastIndex + 1;
		} else index = Math.max(this.lastIndex, 0);
		this.lastIndex = index;

		let call = this.calls.get(index);
		if (!call) {
			call = { name: "", args: "" };
			this.calls.set(index, call);
		}
		if (typeof t.id === "string" && t.id) call.id = t.id;
		const fn = t.function;
		if (typeof fn?.name === "string" && fn.name && !call.name) {
			call.name = fn.name;
		}
		if (typeof fn?.arguments === "string") call.args += fn.arguments;
		else if (fn?.arguments && typeof fn.arguments === "object") {
			call.args = JSON.stringify(fn.arguments);
		}
	}

	private hasId(id: string): boolean {
		for (const c of this.calls.values()) if (c.id === id) return true;
		return false;
	}

	/** One tool_call event per complete call, in index order. */
	finish(): TurnEvent[] {
		const events: TurnEvent[] = [];
		const known = TOOL_NAMES as readonly string[];
		for (const index of [...this.calls.keys()].sort((a, b) => a - b)) {
			const c = this.calls.get(index);
			// A call the client cannot run is dropped rather than forwarded.
			if (!c || !known.includes(c.name)) continue;
			const call: ToolCall = {
				id: c.id ?? fallbackId(),
				name: c.name,
				args: parseArgs(c.args),
			};
			events.push({ type: "tool_call", call });
		}
		return events;
	}
}

function parseArgs(raw: string): Record<string, unknown> {
	if (!raw.trim()) return {};
	try {
		const v = JSON.parse(raw);
		return typeof v === "object" && v !== null && !Array.isArray(v) ? v : {};
	} catch {
		return {};
	}
}

/** `content` is a string, or an array of typed chunks. Only text counts; thinking is dropped. */
function contentText(content: unknown): string {
	if (typeof content === "string") return content;
	if (!Array.isArray(content)) return "";
	let out = "";
	for (const part of content) {
		if (typeof part === "string") out += part;
		else if (part?.type === "text" && typeof part.text === "string") {
			out += part.text;
		}
	}
	return out;
}

/** Parse a whole upstream byte stream into TurnEvents (without the final `done`). */
export async function* parseUpstream(
	body: AsyncIterable<Uint8Array>,
): AsyncGenerator<TurnEvent> {
	const decoder = new TextDecoder();
	const sse = new SseParser();
	const state = new ChatStreamState();
	for await (const bytes of body) {
		for (const payload of sse.push(decoder.decode(bytes, { stream: true }))) {
			yield* state.handle(payload);
		}
	}
	for (const payload of sse.push(decoder.decode()))
		yield* state.handle(payload);
	for (const payload of sse.flush()) yield* state.handle(payload);
	yield* state.finish();
}

export interface ModelOptions {
	/** Aborts the upstream request, e.g. when the client disconnects */
	signal?: AbortSignal;
	fetchImpl?: typeof fetch;
}

/** Stream one model turn as TurnEvents, ending with `done` or an `error`. */
export async function* streamModel(
	config: Config,
	request: TurnRequest,
	options: ModelOptions = {},
): AsyncGenerator<TurnEvent> {
	const timeout = AbortSignal.timeout(config.upstreamTimeoutMs);
	const signal = options.signal
		? AbortSignal.any([options.signal, timeout])
		: timeout;
	try {
		const response = await (options.fetchImpl ?? fetch)(
			`${config.baseUrl}/chat/completions`,
			{
				method: "POST",
				headers: {
					"Content-Type": "application/json",
					Accept: "text/event-stream",
					Authorization: `Bearer ${config.apiKey}`,
				},
				body: JSON.stringify(buildRequestBody(config, request)),
				signal,
			},
		);
		if (response.status === 429) {
			yield { type: "error", code: "rate_limited" };
			return;
		}
		if (!response.ok || !response.body) {
			yield { type: "error", code: "unavailable" };
			return;
		}
		yield* parseUpstream(response.body as unknown as AsyncIterable<Uint8Array>);
		yield { type: "done" };
	} catch {
		// Aborts (client gone or 60 s timeout) and network failures alike.
		yield { type: "error", code: "unavailable" };
	}
}
