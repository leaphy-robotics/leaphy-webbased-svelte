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

test("text deltas, string and array content, thinking ignored", async () => {
	const body =
		sse({ choices: [{ delta: { role: "assistant", content: "Hel" } }] }) +
		sse({
			choices: [
				{
					delta: {
						content: [
							{
								type: "thinking",
								thinking: [{ type: "text", text: "secret" }],
							},
							{ type: "text", text: "lo" },
						],
					},
				},
			],
		}) +
		sse({ choices: [{ delta: {}, finish_reason: "stop" }] }) +
		"data: [DONE]\n\n";
	for (const size of [1, 7, 1000]) {
		const events = await collect(parseUpstream(chunks(cut(body, size))));
		assert.deepEqual(events, [
			{ type: "text", delta: "Hel" },
			{ type: "text", delta: "lo" },
		]);
	}
});

test("tool call arguments split across chunks", async () => {
	const body =
		sse({
			choices: [
				{
					delta: {
						tool_calls: [
							{
								index: 0,
								id: "abc123xyz",
								type: "function",
								function: { name: "show_blocks", arguments: '{"fo' },
							},
						],
					},
				},
			],
		}) +
		sse({
			choices: [
				{
					delta: {
						tool_calls: [{ index: 0, function: { arguments: 'cus":"a' } }],
					},
				},
			],
		}) +
		sse({
			choices: [
				{
					delta: { tool_calls: [{ index: 0, function: { arguments: 'b"}' } }] },
				},
			],
		}) +
		sse({
			choices: [
				{
					delta: {
						tool_calls: [
							{
								index: 1,
								id: "second999",
								function: {
									name: "suggest_replies",
									arguments: '{"replies":["x"]}',
								},
							},
						],
					},
				},
			],
		}) +
		"data: [DONE]\n\n";
	for (const size of [3, 50, 5000]) {
		const events = await collect(parseUpstream(chunks(cut(body, size))));
		assert.deepEqual(events, [
			{
				type: "tool_call",
				call: { id: "abc123xyz", name: "show_blocks", args: { focus: "ab" } },
			},
			{
				type: "tool_call",
				call: {
					id: "second999",
					name: "suggest_replies",
					args: { replies: ["x"] },
				},
			},
		]);
	}
});

test("unparsable arguments become {} and unknown tools are dropped", async () => {
	const body =
		sse({
			choices: [
				{
					delta: {
						tool_calls: [
							{
								index: 0,
								id: "a",
								function: { name: "show_blocks", arguments: "{oops" },
							},
						],
					},
				},
			],
		}) +
		sse({
			choices: [
				{
					delta: {
						tool_calls: [
							{
								index: 1,
								id: "b",
								function: { name: "hack", arguments: "{}" },
							},
						],
					},
				},
			],
		});
	const events = await collect(parseUpstream(chunks([body])));
	assert.deepEqual(events, [
		{ type: "tool_call", call: { id: "a", name: "show_blocks", args: {} } },
	]);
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

test("streamModel: success ends with done, 429 and 500 map to errors", async () => {
	const config = loadConfig({ MISTRAL_API_KEY: "k" });
	const ok = await collect(
		streamModel(config, validRequest(), {
			fetchImpl: fakeFetch(200, [
				sse({ choices: [{ delta: { content: "yo" } }] }),
				"data: [DONE]\n\n",
			]),
		}),
	);
	assert.deepEqual(ok, [{ type: "text", delta: "yo" }, { type: "done" }]);
	assert.deepEqual(
		await collect(
			streamModel(config, validRequest(), { fetchImpl: fakeFetch(429, []) }),
		),
		[{ type: "error", code: "rate_limited" }],
	);
	assert.deepEqual(
		await collect(
			streamModel(config, validRequest(), { fetchImpl: fakeFetch(500, []) }),
		),
		[{ type: "error", code: "unavailable" }],
	);
	const boom = (async () => {
		throw new Error("network");
	}) as typeof fetch;
	assert.deepEqual(
		await collect(streamModel(config, validRequest(), { fetchImpl: boom })),
		[{ type: "error", code: "unavailable" }],
	);
});
