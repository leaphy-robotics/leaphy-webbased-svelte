/** HTTP entry point: /health and POST /help/turn (server-sent events). */
import {
	createServer,
	type IncomingMessage,
	type Server,
	type ServerResponse,
} from "node:http";
import { type Config, loadConfig } from "./config.ts";
import { logTurn } from "./log.ts";
import { mockTurn } from "./mock.ts";
import { streamModel } from "./model.ts";
import type { TurnEvent, TurnRequest } from "./protocol.ts";
import { FairUse } from "./ratelimit.ts";
import { MAX_BODY_BYTES, validateTurnRequest } from "./validate.ts";

export interface AppOptions {
	/** Receives the anonymous per-turn log line. Defaults to stdout. */
	log?: (line: string) => void;
	fetchImpl?: typeof fetch;
}

const sleep = (ms: number) =>
	new Promise<void>((resolve) => setTimeout(resolve, ms));

function corsHeaders(config: Config, req: IncomingMessage) {
	const origin = req.headers.origin;
	const headers: Record<string, string> = {
		// The client page is cross-origin isolated (COEP require-corp).
		"Cross-Origin-Resource-Policy": "cross-origin",
		Vary: "Origin",
	};
	if (origin && config.allowedOrigins.includes(origin)) {
		headers["Access-Control-Allow-Origin"] = origin;
		headers["Access-Control-Allow-Methods"] = "GET, POST, OPTIONS";
		headers["Access-Control-Allow-Headers"] = "Content-Type";
		headers["Access-Control-Max-Age"] = "600";
	}
	return headers;
}

function sendJson(
	res: ServerResponse,
	status: number,
	body: unknown,
	headers: Record<string, string>,
) {
	res.writeHead(status, { ...headers, "Content-Type": "application/json" });
	res.end(JSON.stringify(body));
}

/** Read the body, failing once it passes the size cap. */
async function readBody(req: IncomingMessage): Promise<string | undefined> {
	const chunks: Buffer[] = [];
	let size = 0;
	for await (const chunk of req) {
		size += (chunk as Buffer).length;
		if (size > MAX_BODY_BYTES) return undefined;
		chunks.push(chunk as Buffer);
	}
	return Buffer.concat(chunks).toString("utf8");
}

function clientIp(req: IncomingMessage): string {
	const forwarded = req.headers["x-forwarded-for"];
	const first = (Array.isArray(forwarded) ? forwarded[0] : forwarded)
		?.split(",")[0]
		?.trim();
	return first || req.socket.remoteAddress || "unknown";
}

async function* mockEvents(
	config: Config,
	request: TurnRequest,
): AsyncGenerator<TurnEvent> {
	for (const event of mockTurn(request)) {
		if (config.mockDelayMs) await sleep(config.mockDelayMs);
		yield event;
	}
}

export function createHelpServer(
	config: Config,
	options: AppOptions = {},
): Server {
	const fairUse = new FairUse(
		config.rateLimitSession,
		config.rateLimitIp,
		config.rateLimitWindowMs,
	);

	async function turn(
		req: IncomingMessage,
		res: ServerResponse,
		cors: Record<string, string>,
	) {
		const raw = await readBody(req);
		let parsed: unknown;
		try {
			parsed = raw === undefined ? undefined : JSON.parse(raw);
		} catch {
			parsed = undefined;
		}
		const validated = validateTurnRequest(parsed);
		if (!validated.ok) {
			return sendJson(res, 400, { code: "bad_request" }, cors);
		}
		const request = validated.value;
		if (!fairUse.take(request.session, clientIp(req))) {
			return sendJson(res, 429, { code: "rate_limited" }, cors);
		}

		res.writeHead(200, {
			...cors,
			"Content-Type": "text/event-stream; charset=utf-8",
			"Cache-Control": "no-cache, no-transform",
			Connection: "keep-alive",
			"X-Accel-Buffering": "no",
		});
		const abort = new AbortController();
		res.on("close", () => {
			if (!res.writableEnded) abort.abort();
		});

		const started = Date.now();
		const tools: string[] = [];
		let error: string | undefined;
		const events = config.mock
			? mockEvents(config, request)
			: streamModel(config, request, {
					signal: abort.signal,
					fetchImpl: options.fetchImpl,
				});
		for await (const event of events) {
			if (event.type === "tool_call") tools.push(event.call.name);
			if (event.type === "error") error = event.code;
			if (!res.writableEnded && !res.destroyed)
				res.write(`data: ${JSON.stringify(event)}\n\n`);
			if (abort.signal.aborted) break;
		}
		res.end();
		logTurn({ request, tools, ms: Date.now() - started, error }, options.log);
	}

	return createServer((req, res) => {
		const cors = corsHeaders(config, req);
		const path = (req.url ?? "").split("?")[0];
		const fail = () => {
			if (!res.headersSent) sendJson(res, 500, { code: "unavailable" }, cors);
			else res.end();
		};

		if (req.method === "OPTIONS") {
			res.writeHead(204, cors);
			res.end();
		} else if (req.method === "GET" && path === "/health") {
			sendJson(res, 200, { ok: true, mock: config.mock }, cors);
		} else if (req.method === "POST" && path === "/help/turn") {
			// Browsers always say where a POST comes from, so only our own pages get answers
			if (!config.allowedOrigins.includes(req.headers.origin ?? "")) {
				sendJson(res, 403, { code: "forbidden" }, cors);
			} else turn(req, res, cors).catch(fail);
		} else {
			sendJson(res, 404, { code: "not_found" }, cors);
		}
	});
}

function main() {
	try {
		process.loadEnvFile();
	} catch {
		// no .env file: fine
	}
	const config = loadConfig();
	const server = createHelpServer(config);
	server.listen(config.port, () => {
		const mode = config.mock
			? `MOCK mode (${config.mockReason}): the model is never called`
			: `model ${config.model} at ${config.baseUrl}`;
		console.log(`help server on http://localhost:${config.port}, ${mode}`);
		if (!config.mock && !config.apiKey) {
			console.log(
				"MISTRAL_API_KEY is not set: turns will answer 'unavailable'",
			);
		}
	});
}

if (import.meta.main) main();
