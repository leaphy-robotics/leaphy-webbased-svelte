import { readdirSync, readFileSync } from "node:fs";
import { expect, type Frame, type Page } from "@playwright/test";
import { strictTest as test } from "./utils";

/**
 * The requests a page that embeds the editor can send: info, read, write and
 * draw. The test page plays that page: it holds the editor in an iframe and
 * talks to it with postMessage.
 */

type Result = { type: "result"; id: string; ok: boolean } & Record<string, any>;

const EXAMPLES = "src/lib/education/examples";
/** A robot each example is made for */
const EXAMPLE_ROBOTS: Record<string, string> = {
	belly_sensor: "l_flitz_nano",
	hand_sensor: "l_flitz_nano",
	blink: "l_original",
};

async function host(page: Page) {
	await page.goto("/404-host");
	await page.setContent(`<iframe id="embed" style="width:1200px;height:800px"></iframe>
<img id="drawing">
<script>
	window.messages = [];
	window.addEventListener("message", (event) => window.messages.push(event.data));
	window.ask = (requests) => {
		const frame = document.getElementById("embed").contentWindow;
		return Promise.all(requests.map((request) => new Promise((resolve) => {
			const listener = (event) => {
				if (event.data?.type === "result" && event.data.id === request.id) {
					window.removeEventListener("message", listener);
					resolve(event.data);
				}
			};
			window.addEventListener("message", listener);
			frame.postMessage(request, "*");
		})));
	};
</script>`);
	await page.evaluate((url) => {
		(document.getElementById("embed") as HTMLIFrameElement).src = url;
	}, new URL("/?embed=true", page.url()).href);
	await page.waitForFunction(() =>
		(window as any).messages.some((m: any) => m?.type === "ready"),
	);
	return page.frames().find((frame) => frame.url().includes("embed=true"));
}

let next = 0;
/** Sends requests all at once and returns the answers in the same order */
function ask(page: Page, ...requests: Record<string, unknown>[]) {
	return page.evaluate(
		(requests) => (window as any).ask(requests) as Promise<Result[]>,
		requests.map((request) => ({
			id: `r${next++}`,
			robot: "l_starling",
			locale: "en",
			...request,
		})),
	);
}

async function askOne(page: Page, request: Record<string, unknown>) {
	const [result] = await ask(page, request);
	expect(result.errors).toBeUndefined();
	return result;
}

/** The old way in: open a project and wait for the change it sends */
async function open(
	page: Page,
	content: string,
	name = "project.l_starling",
	locale = "en",
) {
	const changes = () =>
		page.evaluate(
			() =>
				(window as any).messages.filter((m: any) => m?.type === "change")
					.length,
		);
	const before = await changes();
	await page.evaluate(
		(message) =>
			(
				document.getElementById("embed") as HTMLIFrameElement
			).contentWindow.postMessage(message, "*"),
		{
			type: "open",
			name,
			content,
			locale,
			exports: { workspace: true, workspaceSvg: true, pseudo: true },
		},
	);
	await expect.poll(changes).toBeGreaterThan(before);
	return page.evaluate(() =>
		(window as any).messages.findLast((m: any) => m?.type === "change"),
	);
}

/**
 * Blocks without what pseudocode doesn't hold: ids, places, comments, shadow
 * blocks (written ones are real blocks), and switched off blocks
 */
function normalize(content: string) {
	const json = JSON.parse(content);
	const names = new Map<string, string>();
	for (const item of [
		...(json.variables ?? []),
		...(json.lists ?? []),
		...(json.mesh ?? []),
	])
		names.set(item.id, item.name);

	const walk = (value: any): any => {
		if (typeof value === "string") return names.get(value) ?? value;
		if (Array.isArray(value)) return value.map(walk);
		if (!value || typeof value !== "object") return value;
		// A variable field: by name
		if (names.has(value.id)) return names.get(value.id);
		const result: Record<string, any> = {};
		for (const [key, inner] of Object.entries(value).sort(([a], [b]) =>
			a.localeCompare(b),
		)) {
			if (["id", "x", "y", "icons", "enabled", "disabledReasons"].includes(key))
				continue;
			// A shadow that a block covers isn't written: pseudocode shows what is plugged in
			if (key === "shadow" && "block" in value) continue;
			result[key === "shadow" ? "block" : key] = walk(inner);
		}
		return result;
	};
	// Stacks in any order: written ones go top to bottom as they read
	return walk(json.blocks.blocks)
		.map((stack: unknown) => JSON.stringify(stack))
		.sort();
}

/** What the editor in the iframe has open, to see that nothing changed */
function editorState(frame: Frame) {
	return frame.evaluate(async () => {
		const { default: blockly } = await import(
			"/src/lib/state/blockly.svelte.ts" as string
		);
		const { default: extensions } = await import(
			"/src/lib/domain/blockly/extensions.svelte.ts" as string
		);
		// The same module instances as the app: the URLs it loaded them from
		const loaded = (path: string) =>
			import(
				performance
					.getEntriesByType("resource")
					.map((entry) => entry.name)
					.find((url) => url.includes(path)) as string
			);
		const { PinSelectorField } = await loaded("/blocks/src/index.ts");
		const { Msg, serialization } = await loaded("/deps/blockly.js");
		return {
			workspace: JSON.stringify(
				serialization.workspaces.save(blockly.workspace),
			),
			undo: blockly.workspace.getUndoStack().length,
			extensions: [...extensions.enabled],
			words: document.querySelector(".injectionDiv")?.textContent,
			messages: JSON.stringify(Msg),
			pins: PinSelectorField.digitalPinOptions.length,
		};
	});
}

const PROGRAM = `leaphy_start() STACK {
  variables_set(VAR="speed", VALUE=10)
  controls_repeat_forever() DO {
    lists_add(LIST="scores", VALUE=$speed)
    controls_if(IF0=logic_compare(OP=LT, A=leaphy_sonar_read(TRIG_PIN=DEFAULT, ECHO_PIN=DEFAULT), B=___)) DO0 {
      ___
      mesh_broadcast_signal(SIGNAL="drive")
    }
    procedures_callnoreturn(state={"name":"blink","params":[]})
  }
}

procedures_defnoreturn(NAME="blink") STACK {
  leaphy_io_digitalwrite(PIN=13, STATE=true)
  time_delay(UNIT=ms, DELAY_TIME_MILI=500)
}

mesh_on_signal(SIGNAL="drive") STACK {
  leaphy_original_servo_move(DIRECTION=forward, SPEED=100)
}`;

test("info tells how to write blocks and wiring, for the robot and in its language", async ({
	page,
}) => {
	await host(page);
	const [starling, flitz] = await ask(
		page,
		{ type: "info" },
		{ type: "info", robot: "l_flitz_nano", locale: "nl" },
	);

	expect(starling.guide).toContain('"part NAME is KIND"');
	expect(starling.guide).toContain("A blank line starts a separate stack.");
	expect(starling.guide).toContain("wired by hand: left on D12");
	expect(starling.guide).toContain("Get ToF gives millimetres");
	// Extensions for both boards a Starling can hold, with what they need and their buttons
	expect(starling.guide).toContain(
		'## mesh "Mesh" (extension "Mesh", only on an Arduino Nano ESP32 board)\nButton "Create signal"',
	);
	expect(starling.guide).toContain('## lists "Lists" (extension "Lists")');
	expect(starling.guide).toContain(
		"mesh_broadcast_signal(SIGNAL=<signal name>)",
	);
	expect(starling.guide).toContain("procedures_callnoreturn(");
	expect(starling.guide).not.toContain("ml_classify");
	for (const words of ["the student", "show_wiring", "show_blocks"])
		expect(starling.guide).not.toContain(words);

	expect(flitz.guide).toContain("The words on the blocks are in Dutch.");
	expect(flitz.guide).toContain('"herhaal voor altijd {DO}"');
	expect(flitz.guide).toContain('## flitz_nano "Leaphy Flitz"');
	expect(flitz.guide).toContain("The Flitz is a robot with a face");
	expect(flitz.guide).toContain("(Dutch: buiksensor)");
	expect(flitz.guide).not.toContain("(extension ");
	expect(flitz.guide).not.toContain("## mesh");
});

test("read and write give every example project back", async ({ page }) => {
	await host(page);
	for (const file of readdirSync(EXAMPLES).filter((f) => f.endsWith(".json"))) {
		const robot = EXAMPLE_ROBOTS[file.replace(".json", "")] ?? "l_starling";
		const content = readFileSync(`${EXAMPLES}/${file}`, "utf8");

		const read = await askOne(page, { type: "read", robot, content });
		const written = await askOne(page, {
			type: "write",
			robot,
			text: read.text,
		});
		const again = await askOne(page, {
			type: "read",
			robot,
			content: written.content,
		});
		expect(again.text, file).toBe(read.text);
		expect(again.circuit, file).toBe(read.circuit);
		// The same blocks as the example once the editor has it (which adds settings old files miss)
		const opened = await open(page, content, `project.${robot}`);
		expect(normalize(written.content), file).toEqual(
			normalize(opened.content.workspace),
		);
	}
});

test("what can't be done comes back as errors", async ({ page }) => {
	await host(page);
	const results = await ask(
		page,
		{ type: "write", text: "leaphy_start() STACK {\n  nonsense_block()\n}" },
		{ type: "write", text: "leaphy_flitz_led(FLITZ_LED_R=1)" },
		{ type: "write", text: "leaphy_start( STACK" },
		{ type: "read", content: "{not json" },
		{
			type: "read",
			content: '{"blocks":{"blocks":[{"type":"no_such_block"}]}}',
		},
		{ type: "draw", circuit: "part x is toaster" },
		{ type: "draw", content: '{"blocks":{"blocks":[]}}' },
		{ type: "info", robot: "l_toaster" },
		{ type: "info", locale: "fr" },
	);
	for (const result of results) {
		expect(result.ok).toBe(false);
		expect(result.errors.length).toBeGreaterThan(0);
	}
	expect(results[0].errors[0]).toMatch(
		/^Line 2: There is no block called nonsense_block/,
	);
	expect(results[1].errors[0]).toContain("leaphy_flitz_led");
	expect(results[5].errors[0]).toContain('Unknown kind of part "toaster"');
});

test("requests leave the open project alone and send no change", async ({
	page,
}) => {
	const frame = await host(page);
	await open(
		page,
		readFileSync(`${EXAMPLES}/blink.json`, "utf8"),
		"project.l_original",
		"nl",
	);
	await frame.waitForTimeout(1500);
	const before = await editorState(frame);
	const changes = await page.evaluate(() => (window as any).messages.length);

	const written: Result = await askOne(page, {
		type: "write",
		robot: "l_nano",
		text: PROGRAM.replace(/\n\nmesh_on_signal[\s\S]*$/, "").replace(
			/\s*mesh_broadcast_signal.*\n/,
			"\n",
		),
	});
	written.circuit = (
		await askOne(page, {
			type: "read",
			robot: "l_nano",
			content: written.content,
		})
	).circuit;
	// All at once, for other robots and languages than the open one
	const results = await ask(
		page,
		{ type: "info", robot: "l_starling", locale: "ua" },
		{ type: "write", text: PROGRAM },
		{ type: "read", robot: "l_flitz_nano", content: written.content },
		{ type: "draw", locale: "en", content: written.content },
		{ type: "draw", circuit: written.circuit },
		{ type: "read", robot: "l_nano", content: written.content },
	);
	expect(results.map((result) => result.ok)).toEqual(results.map(() => true));
	expect(results[2].text).toContain("LIST=scores");

	await frame.waitForTimeout(1500);
	expect(await editorState(frame)).toEqual(before);
	// Only the answers came back: no change
	expect(await page.evaluate(() => (window as any).messages.length)).toBe(
		changes + results.length + 2,
	);
});

test("written blocks open with their names, stacks apart, and gaps", async ({
	page,
}) => {
	const frame = await host(page);
	const { content } = await askOne(page, { type: "write", text: PROGRAM });
	expect(JSON.parse(content).extensions.enabled.sort()).toEqual([
		"l_lists",
		"l_mesh",
	]);

	const change = await open(page, content);
	expect(change.content.workspaceSvg).toMatch(/^data:image\/svg\+xml,/);
	expect(change.content.pseudo).toContain(
		"mesh_broadcast_signal(SIGNAL=drive)",
	);
	const read = await askOne(page, {
		type: "read",
		content: change.content.workspace,
	});
	expect(read.text).toBe((await askOne(page, { type: "read", content })).text);

	const shown = await frame.evaluate(async () => {
		const { default: blockly } = await import(
			"/src/lib/state/blockly.svelte.ts" as string
		);
		const boxes = blockly.workspace
			.getTopBlocks(false)
			.map((block: any) => block.getBoundingRectangle());
		const overlaps = boxes.some((a: any, i: number) =>
			boxes.some(
				(b: any, j: number) =>
					i < j &&
					a.left < b.right &&
					b.left < a.right &&
					a.top < b.bottom &&
					b.top < a.bottom,
			),
		);
		return {
			overlaps,
			stacks: boxes.length,
			text: document.querySelector(".blocklyBlockCanvas")?.textContent,
		};
	});
	expect(shown).toMatchObject({ overlaps: false, stacks: 3 });
	for (const name of ["scores", "drive", "speed", "blink", "?"])
		expect(shown.text).toContain(name);
});

test("drawings of blocks and wiring", async ({ page }, testInfo) => {
	await host(page);
	const { content } = await askOne(page, { type: "write", text: PROGRAM });
	const distance = readFileSync(`${EXAMPLES}/distance.json`, "utf8");
	const { circuit } = await askOne(page, { type: "read", content: distance });
	expect(circuit).toContain("part ultrasonic");

	const drawings = {
		blocks: { content },
		"blocks-nl": { content, locale: "nl" },
		wiring: { circuit },
	};
	for (const [name, request] of Object.entries(drawings)) {
		const { image } = await askOne(page, { type: "draw", ...request });
		const size = await page.evaluate(async (image) => {
			const img = document.getElementById("drawing") as HTMLImageElement;
			img.src = image;
			await img.decode();
			return [img.naturalWidth, img.naturalHeight];
		}, image);
		expect(size[0]).toBeGreaterThan(200);
		expect(size[1]).toBeGreaterThan(100);
		await page
			.locator("#drawing")
			.screenshot({ path: testInfo.outputPath(`${name}.png`) });
	}
	const nl = await askOne(page, { type: "draw", content, locale: "nl" });
	expect(decodeURIComponent(nl.image)).toContain("herhaal voor altijd");
});
