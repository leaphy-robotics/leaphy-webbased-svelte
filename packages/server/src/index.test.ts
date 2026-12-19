import assert from "node:assert/strict";
import type { AddressInfo } from "node:net";
import { after, before, test } from "node:test";
import { loadConfig } from "./config.ts";
import { validRequest } from "./fixtures.ts";
import { createHelpServer } from "./index.ts";

const lines: string[] = [];
const config = {
	...loadConfig({ HELP_ROBOT_MOCK: "1", RATE_LIMIT_SESSION: "3" }),
	mockDelayMs: 0,
};
const server = createHelpServer(config, { log: (l) => lines.push(l) });
let base = "";

before(async () => {
	await new Promise<void>((r) => server.listen(0, r));
	base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
after(() => server.close());

const post = (body: unknown, headers: Record<string, string> = {}) =>
	fetch(`${base}/help/turn`, {
		method: "POST",
		headers: {
			"Content-Type": "application/json",
			Origin: "http://localhost:5173",
			...headers,
		},
		body: typeof body === "string" ? body : JSON.stringify(body),
	});

test("health", async () => {
	const res = await fetch(`${base}/health`);
	assert.deepEqual(await res.json(), { ok: true, mock: true });
	assert.equal(res.headers.get("cross-origin-resource-policy"), "cross-origin");
});

test("unknown route is 404", async () => {
	assert.equal((await fetch(`${base}/nope`)).status, 404);
});

test("CORS preflight only for allowed origins", async () => {
	const ok = await fetch(`${base}/help/turn`, {
		method: "OPTIONS",
		headers: { Origin: "http://localhost:5173" },
	});
	assert.equal(ok.status, 204);
	assert.equal(
		ok.headers.get("access-control-allow-origin"),
		"http://localhost:5173",
	);
	const no = await fetch(`${base}/help/turn`, {
		method: "OPTIONS",
		headers: { Origin: "http://evil.example" },
	});
	assert.equal(no.headers.get("access-control-allow-origin"), null);
});

test("a turn streams SSE events ending in done, and logs anonymously", async () => {
	const res = await post(validRequest());
	assert.equal(res.status, 200);
	assert.match(res.headers.get("content-type") ?? "", /text\/event-stream/);
	assert.equal(
		res.headers.get("access-control-allow-origin"),
		"http://localhost:5173",
	);
	const text = await res.text();
	const events = text
		.split("\n\n")
		.filter(Boolean)
		.map((b) => JSON.parse(b.replace(/^data: /, "")));
	assert.ok(events.some((e) => e.type === "text"));
	assert.ok(
		events.some(
			(e) => e.type === "tool_call" && e.call.name === "suggest_replies",
		),
	);
	assert.deepEqual(events.at(-1), { type: "done" });

	const log = JSON.parse(lines.at(-1) ?? "");
	assert.equal(log.session.length, 8);
	assert.equal(log.turn, 1);
	assert.deepEqual(log.tools, ["suggest_replies"]);
	assert.equal(log.planSteps, 2);
	assert.equal(log.planDone, 1);
	assert.ok(!(lines.at(-1) ?? "").includes("hello"));
});

test("invalid bodies are 400 JSON, not SSE", async () => {
	const res = await post({ nope: true });
	assert.equal(res.status, 400);
	assert.deepEqual(await res.json(), { code: "bad_request" });
	assert.equal((await post("{not json")).status, 400);
	assert.equal((await post("x".repeat(401 * 1024))).status, 400);
});

test("over the session limit is 429", async () => {
	const req = { ...validRequest(), session: "limited" };
	for (let i = 0; i < 3; i++) await (await post(req)).text();
	const res = await post(req);
	assert.equal(res.status, 429);
	assert.deepEqual(await res.json(), { code: "rate_limited" });
});

test("a turn from another site, or from no site, is refused", async () => {
	const other = await post(validRequest(), { Origin: "http://evil.example" });
	assert.equal(other.status, 403);
	const none = await fetch(`${base}/help/turn`, {
		method: "POST",
		headers: { "Content-Type": "application/json" },
		body: JSON.stringify(validRequest()),
	});
	assert.equal(none.status, 403);
});
