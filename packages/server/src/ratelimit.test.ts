import assert from "node:assert/strict";
import { test } from "node:test";
import { FairUse, SlidingWindowLimiter } from "./ratelimit.ts";

test("sliding window allows up to the limit then recovers", () => {
	const l = new SlidingWindowLimiter(2, 1000);
	assert.ok(l.allows("a", 0));
	l.record("a", 0);
	l.record("a", 100);
	assert.equal(l.allows("a", 500), false);
	assert.equal(l.allows("a", 1001), true); // first hit expired
	assert.equal(l.allows("b", 500), true);
});

test("old entries are pruned", () => {
	const l = new SlidingWindowLimiter(5, 1000);
	for (let i = 0; i < 100; i++) l.record(`k${i}`, i);
	assert.equal(l.size, 100);
	l.record("later", 5000); // triggers a sweep
	assert.equal(l.size, 1);
});

test("FairUse limits per session and per ip", () => {
	const f = new FairUse(2, 3, 1000);
	assert.ok(f.take("s1", "ip", 0));
	assert.ok(f.take("s1", "ip", 1));
	assert.equal(f.take("s1", "ip", 2), false); // session limit
	assert.ok(f.take("s2", "ip", 3));
	assert.equal(f.take("s3", "ip", 4), false); // ip limit (3 used)
	assert.ok(f.take("s3", "other", 5));
	assert.ok(f.take("s1", "ip", 1500)); // window passed
});

test("a refused turn does not count", () => {
	const f = new FairUse(1, 10, 1000);
	assert.ok(f.take("s", "ip", 0));
	assert.equal(f.take("s", "ip", 1), false);
	assert.ok(f.take("t", "ip", 2));
});
