import assert from "node:assert/strict";
import { test } from "node:test";
import { loadConfig } from "./config.ts";
import { validRequest } from "./fixtures.ts";
import {
	buildRequestBody,
	mapMessages,
	parseUpstream,
	streamModel,
} from "./model.ts";
import type { TurnEvent, TurnRequest } from "./protocol.ts";
import { SseParser } from "./sse.ts";

const enc = new TextEncoder();

async function* chunks(parts: string[]) {
	for (const p of parts) yield enc.encode(p);
}

async function collect(it: AsyncIterable<TurnEvent>) {
	const out: TurnEvent[] = [];
	for await (const e of it) out.push(e);
	return out;
}

const sse = (o: unknown) => `data: ${JSON.stringify(o)}\n\n`;

/** Cuts a string into pieces of n characters, to split anywhere. */
const cut = (s: string, n: number) => {
	const out: string[] = [];
	for (let i = 0; i < s.length; i += n) out.push(s.slice(i, i + n));
	return out;
};

test("SseParser handles split chunks, CRLF, comments and multi-line data", () => {
	const p = new SseParser();
	const got = [
		...p.push("data: a\r"),
		...p.push("\n\r\n: ping\n\ndata: b"),
		...p.push("\ndata: c\n\ndata: [DO"),
		...p.push("NE]\n\n"),
	];
	assert.deepEqual(got, ["a", "b\nc", "[DONE]"]);
	assert.deepEqual(new SseParser().flush(), []);
});

/** What the model sends: pieces of text, or pieces of a tool call */
const delta = (delta: unknown) => sse({ choices: [{ delta }] });
const piece = (index: number, args: string, name?: string, id?: string) =>
	delta({ tool_calls: [{ index, id, function: { name, arguments: args } }] });

test("text deltas, string and array content, thinking ignored", async () => {
	const body =
		delta({ role: "assistant", content: "Hel" }) +
		delta({
			content: [
				{ type: "thinking", thinking: [{ type: "text", text: "secret" }] },
				{ type: "text", text: "lo" },
			],
		}) +
		delta({}) +
		"data: [DONE]\n\n";
	for (const size of [1, 7, 1000]) {
		const events = await collect(parseUpstream(chunks(cut(body, size))));
		assert.deepEqual(events, [
			{ type: "text", delta: "Hel" },
			{ type: "text", delta: "lo" },
		]);
	}
});

test("tool calls: split arguments are joined, broken ones become {}, unknown tools are dropped", async () => {
	const body =
		piece(0, '{"fo', "show_blocks", "abc123xyz") +
		piece(0, 'cus":"a') +
		piece(0, 'b"}') +
		piece(1, '{"replies":["x"]}', "suggest_replies", "second999") +
		piece(2, "{oops", "show_blocks", "a") +
		piece(3, "{}", "hack", "b") +
		"data: [DONE]\n\n";
	for (const size of [3, 50, 5000]) {
		const events = await collect(parseUpstream(chunks(cut(body, size))));
		assert.deepEqual(
			events.map((event) => event.type === "tool_call" && event.call),
			[
				{ id: "abc123xyz", name: "show_blocks", args: { focus: "ab" } },
				{ id: "second999", name: "suggest_replies", args: { replies: ["x"] } },
				{ id: "a", name: "show_blocks", args: {} },
			],
		);
	}
});

test("message mapping", () => {
	const req: TurnRequest = {
		...validRequest(),
		messages: [
			{ role: "user", content: "hi" },
			{
				role: "assistant",
				content: "",
				toolCalls: [{ id: "c1", name: "show_blocks", args: { a: 1 } }],
			},
			{ role: "tool", toolCallId: "c1", name: "show_blocks", content: "done" },
		],
	};
	const m = mapMessages(req);
	assert.equal(m[0]?.role, "system");
	assert.deepEqual(m.slice(1), [
		{ role: "user", content: "hi" },
		{
			role: "assistant",
			content: "",
			tool_calls: [
				{
					id: "c1",
					type: "function",
					function: { name: "show_blocks", arguments: '{"a":1}' },
				},
			],
		},
		{ role: "tool", tool_call_id: "c1", name: "show_blocks", content: "done" },
	]);
	const body = buildRequestBody(loadConfig({ MISTRAL_API_KEY: "k" }), req);
	assert.equal(body.model, "zai-glm-5-3");
	assert.equal(body.stream, true);
	assert.equal(body.tool_choice, "auto");
	assert.equal(body.tools[0]?.type, "function");
});

function fakeFetch(status: number, parts: string[]): typeof fetch {
	return (async () =>
		new Response(status === 200 ? new Blob([parts.join("")]).stream() : null, {
			status,
		})) as typeof fetch;
}

test("streamModel: success ends with done, failures map to errors", async () => {
	const config = loadConfig({ MISTRAL_API_KEY: "k" });
	const run = (fetchImpl: typeof fetch) =>
		collect(streamModel(config, validRequest(), { fetchImpl }));
	const unavailable = [{ type: "error", code: "unavailable" }];

	assert.deepEqual(
		await run(fakeFetch(200, [delta({ content: "yo" }), "data: [DONE]\n\n"])),
		[{ type: "text", delta: "yo" }, { type: "done" }],
	);
	assert.deepEqual(await run(fakeFetch(429, [])), [
		{ type: "error", code: "rate_limited" },
	]);
	assert.deepEqual(await run(fakeFetch(500, [])), unavailable);
	assert.deepEqual(
		await run(() => Promise.reject(new Error("network"))),
		unavailable,
	);
});
