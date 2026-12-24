import assert from "node:assert/strict";
import { test } from "node:test";
import { validRequest } from "./fixtures.ts";
import { buildSystemPrompt } from "./prompt.ts";

function promptFor(id: string, name: string, extendable = true) {
	const { context } = validRequest();
	return buildSystemPrompt({
		...context,
		robot: { id, name },
		...(extendable ? {} : { extensions: [] }),
	});
}

test("the Original gets its own notes, and can hold either Nano", () => {
	const prompt = promptFor("l_original", "Leaphy Original");
	assert.match(prompt, /The Original drives on two DC motors/);
	assert.match(prompt, /two DC motors that the student wires themselves/);
	assert.match(prompt, /Nothing on an Original is connected out of the box/);
	assert.match(prompt, /red D5, green D6, blue D7, ground D8/);
	assert.match(prompt, /can hold an Arduino Nano or an Arduino Nano ESP32/);
	assert.doesNotMatch(prompt, /The Starling drives on/);
});

test("the Flitz gets the names of its parts and no word about adding extensions", () => {
	const prompt = promptFor("l_flitz_nano", "Leaphy Flitz", false);
	for (const name of ["neuslampje", "buiksensor", "handsensor"])
		assert.match(prompt, new RegExp(name));
	assert.match(prompt, /It normally goes on D3/);
	assert.match(prompt, /So skip plugging in/);
	assert.match(prompt, /none: this robot can't be extended/);
	assert.doesNotMatch(prompt, /Add extension|Open remote control/);
	assert.doesNotMatch(prompt, /can hold an Arduino Nano or/);
});

test("a loose Nano gets its shields and where the distance sensor goes", () => {
	const prompt = promptFor("l_nano", "Arduino Nano");
	assert.match(prompt, /draws one when the blocks need it/);
	assert.match(prompt, /straight on A3 and A2 of the main board/);
	assert.match(prompt, /There are two motor blocks/);
	assert.doesNotMatch(prompt, /The Original drives on/);
});

test("the Starling keeps its notes and the extension button", () => {
	const prompt = promptFor("l_starling", "Leaphy Starling");
	assert.match(prompt, /left on D12, right on D13/);
	assert.match(prompt, /"Add extension" at the bottom of the block menu/);
});
