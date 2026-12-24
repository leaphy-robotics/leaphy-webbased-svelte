import { expect, type Page, type Request, type Route } from "@playwright/test";
import { goToHomePage, selectRobot, strictTest as test } from "./utils";

/**
 * The help robot panel. The server runs in mock mode (see playwright.config.ts),
 * a scripted stand-in that reacts to keywords, so the answers are predictable.
 */

const SONAR = "leaphy_sonar_read(TRIG_PIN=7, ECHO_PIN=8)";

const SONAR_PROGRAM = `leaphy_start() STACK {
  controls_repeat_forever() DO {
    controls_if(IF0=logic_compare(OP=LT, A=${SONAR}, B=10)) DO0 {
      leaphy_serial_print_line(VALUE="close")
    }
  }
}`;

const BIG_PROGRAM = `leaphy_start() STACK {
  variables_set(VAR="speed", VALUE=math_arithmetic(OP=ADD, A=2, B=math_arithmetic(OP=MULTIPLY, A=3, B=4)))
  controls_repeat_forever() DO {
    controls_if(IF0=logic_compare(OP=LT, A=${SONAR}, B=$speed)) DO0 {
      math_change(VAR="speed", DELTA=1)
      time_delay(UNIT=ms, DELAY_TIME_MILI=500)
    } ELSE {
      leaphy_serial_print_value(NAME="distance", VALUE=${SONAR})
    }
  }
}`;

const TURN = "**/help/turn";

const panel = (page: Page) => page.getByTestId("helprobot-panel");
const students = (page: Page) => page.getByTestId("helprobot-student");
const robots = (page: Page) => page.getByTestId("helprobot-robot");
const snippets = (page: Page) =>
	panel(page).getByRole("img", { name: "Blocks from the help robot" });
const textbox = (page: Page) => panel(page).getByRole("textbox");

/** Runs a function against the debug hooks the page exposes in dev and test mode */
function hooks<T, A = undefined>(
	page: Page,
	fn: (hooks: any, arg: A) => T,
	arg?: A,
): Promise<Awaited<T>> {
	return page.evaluate(
		([source, value]) =>
			new Function("hooks", "arg", `return (${source})(hooks, arg)`)(
				(window as any).__helprobot,
				value,
			),
		[fn.toString(), arg] as [string, A | undefined],
	);
}

async function waitForEditor(page: Page) {
	await page.waitForFunction(() => {
		const hooks = (window as any).__helprobot;
		if (!hooks) return false;
		try {
			hooks.program();
			return true;
		} catch {
			return false;
		}
	});
}

async function startWith(page: Page, robot: string) {
	await selectRobot(page, robot);
	await waitForEditor(page);
}

const loadProgram = (page: Page, code: string) =>
	hooks(page, (h, code) => h.loadProgram(code), code);

/** Adds the Mesh extension, as the extension list does */
async function addMesh(page: Page) {
	await page.evaluate(async () => {
		const { default: extensions } = await import(
			"/src/lib/domain/blockly/extensions.svelte.ts" as string
		);
		extensions.toggle("l_mesh");
	});
}

/** Makes a mesh signal with the button in the Mesh category, which adding it opened */
async function createSignal(
	page: Page,
	button: string,
	confirm: string,
	name: string,
) {
	await page.getByText(button, { exact: true }).click();
	await page.getByRole("textbox").last().fill(name);
	await page.getByRole("button", { name: confirm, exact: true }).click();
}

async function openPanel(page: Page) {
	await page.getByTestId("helprobot-toggle").click();
	await expect(panel(page)).toBeVisible();
	await expect(robots(page).first()).toBeVisible();
}

/** The help robot is not busy: no answer is still coming in */
async function expectIdle(page: Page) {
	await expect(
		page.locator('[data-testid="helprobot-robot"][aria-busy="true"]'),
	).toHaveCount(0);
	// The marker the robot writes where a picture belongs is never shown
	await expect(page.getByTestId("helprobot-panel")).not.toContainText("[[show");
}

/** Runs an action that sends a question and waits until the whole answer is in */
async function sending(page: Page, action: () => Promise<unknown>) {
	const before = await students(page).count();
	await action();
	await expect(students(page)).toHaveCount(before + 1);
	await expectIdle(page);
}

async function ask(page: Page, question: string) {
	await sending(page, async () => {
		await textbox(page).fill(question);
		await textbox(page).press("Enter");
	});
}

/**
 * Records the turn requests that start with something the student said or did
 * (not the follow-up rounds after a tool), and lets all of them through.
 */
function recordTurns(page: Page) {
	const bodies: any[] = [];
	return page
		.route(TURN, async (route) => {
			const body = route.request().postDataJSON();
			if (body.messages.at(-1).role === "user") bodies.push(body);
			await route.continue();
		})
		.then(() => bodies);
}

function lastMessage(body: any): string {
	return body.messages.at(-1).content;
}

const guide = (page: Page) => page.getByTestId("helprobot-guide");
const stops = (page: Page) =>
	guide(page).getByRole("button", { name: /^\d\. / });
const stop = (page: Page, number: number) =>
	guide(page).getByRole("button", { name: new RegExp(`^${number}\\. `) });
const progress = (page: Page, done: number) =>
	expect(guide(page).getByRole("progressbar")).toHaveAttribute(
		"aria-valuenow",
		String(done),
	);
const stepOf = (page: Page, number: number) =>
	expect(guide(page)).toContainText(`Step ${number} of 5`);
/** The short cheer over a finished step */
const cheer = (page: Page) =>
	guide(page)
		.getByRole("status")
		.filter({ hasText: /Step done!|You did it!/ });
const wiring = (page: Page) => panel(page).locator("figure");

/** Opens the panel and asks for the mock's project: the guide shows step 1 */
async function startGuide(page: Page) {
	await openPanel(page);
	await textbox(page).fill("Make my robot avoid walls");
	await textbox(page).press("Enter");
	await expect(guide(page)).toBeVisible();
	// The buttons show once the step's content has arrived
	await expect(page.getByTestId("helprobot-did-this")).toBeVisible();
	await expectIdle(page);
}

/**
 * Presses the button that finishes the current step, sees the cheer and waits
 * until the next step is there (its own button is the sign it has arrived).
 */
async function finishStep(
	page: Page,
	button: "helprobot-did-this" | "helprobot-check",
	next?: number,
) {
	await page.getByTestId(button).click();
	await expect(cheer(page)).toBeVisible();
	if (next) {
		await stepOf(page, next);
		// The student says when the last step (uploading) is done
		const its = next === 5 ? "helprobot-did-this" : "helprobot-check";
		await expect(page.getByTestId(its)).toBeVisible();
	} else await expect(page.getByTestId("helprobot-finished")).toBeVisible();
	await expectIdle(page);
}

test.describe("with the Leaphy Starling", () => {
	test.beforeEach(goToHomePage);
	test.beforeEach(async ({ page }) => {
		await startWith(page, "Leaphy Starling");
	});

	test("greets locally, without asking the server", async ({ page }) => {
		const requests: Request[] = [];
		page.on("request", (request) => {
			if (request.url().includes("/help/turn")) requests.push(request);
		});

		await openPanel(page);
		await expect(robots(page)).toHaveCount(1);
		await expect(robots(page).first()).toContainText("Leaphy Starling");
		await expect(robots(page).first()).toContainText("help robot");
		await expect(panel(page)).toContainText(
			"The help robot is an AI. It can make mistakes",
		);
		await expectIdle(page);
		expect(requests).toEqual([]);
	});

	test("every block in the catalog survives writing out and reading back", async ({
		page,
	}) => {
		const result = await hooks(page, (h) => h.catalogRoundTrip());
		expect(result.count).toBeGreaterThan(50);
		expect(result.failures).toEqual([]);
	});

	test("a program with if/else, variables, waits and nested values round-trips", async ({
		page,
	}) => {
		const written = await loadProgram(page, BIG_PROGRAM);
		for (const part of [
			"controls_if(",
			"ELSE {",
			"variables_set(",
			"math_change(",
			"time_delay(",
			"math_arithmetic(",
			"leaphy_sonar_read(",
		])
			expect(written).toContain(part);

		const result = await hooks(page, (h) => h.roundTrip());
		expect(result.same).toBe(true);
		expect(result.before).toBe(written);
		expect(result.after).toBe(written);
	});

	test("parse takes gaps, and says why something does not fit", async ({
		page,
	}) => {
		const parse = (code: string) =>
			hooks(page, (h, code) => h.parse(code), code);
		const wrap = (line: string) => `leaphy_start() STACK {\n  ${line}\n}`;
		const errorsOf = async (code: string) => {
			const result = await parse(code);
			expect(result.ok).toBe(false);
			return (result.errors as string[]).join("\n");
		};

		expect(await errorsOf(wrap("made_up_block()"))).toContain(
			"There is no block called made_up_block",
		);
		// A real block, but its extension is not added
		expect(await errorsOf(wrap("lists_create_with()"))).toContain(
			"not available to this student",
		);
		expect(
			await errorsOf(wrap("time_delay(UNIT=years, DELAY_TIME_MILI=1)")),
		).toContain("can't be years. Choose one of: ms, μs, s");
		expect(
			await errorsOf(
				wrap(
					"leaphy_serial_print_line(VALUE=time_delay(UNIT=s, DELAY_TIME_MILI=1))",
				),
			),
		).toContain("stacks under other blocks, so it can't be plugged into");
		expect(
			await errorsOf(
				wrap("leaphy_serial_print_line(VALUE=1)\n  math_number(NUM=3)"),
			),
		).toContain("gives a value, so it has to be plugged into another block");
		expect(await errorsOf(wrap("controls_if(IF1=true) DO1 { ___ }"))).toContain(
			"starts with IF0 and DO0",
		);

		// A gap fits anywhere a block does
		const result = await hooks(
			page,
			(h, code) => h.parse(code),
			"leaphy_start() STACK {\n  ___\n  time_delay(UNIT=s, DELAY_TIME_MILI=___)\n}",
		);
		expect(result.ok).toBe(true);
		expect(result.gaps).toBe(2);
	});

	test("blocks behind a category's button: hidden until the student uses it", async ({
		page,
	}) => {
		await addMesh(page);
		const catalog = () => hooks(page, (h) => h.context().catalog as string);
		const mesh = (text: string) => text.slice(text.indexOf("## mesh"));

		const before = mesh(await catalog());
		expect(before).toMatch(
			/^## mesh "Mesh"\nButton "Create signal": makes a signal [^\n]*\nNot in the menu yet: these appear after the student presses "Create signal" and gives a name\.\nmesh_setup\(/,
		);
		const show = () =>
			hooks(page, (h) =>
				h.runTool(
					{
						name: "show_blocks",
						args: { code: 'mesh_broadcast_signal(SIGNAL="drive")' },
					},
					{ context: h.context() },
				),
			);
		expect((await show()).result).toContain(
			'it appears after they press the button "Create signal" in "Mesh"',
		);

		await createSignal(page, "Create signal", "Ok", "drive");
		const after = mesh(await catalog());
		expect(after).not.toContain("Not in the menu yet");
		expect(after).toContain("mesh_broadcast_signal(SIGNAL=<signal name>)");
		expect((await show()).part?.kind).toBe("blocks");
		// By name, both ways
		expect(await loadProgram(page, "mesh_broadcast_signal(SIGNAL=drive)")).toBe(
			"mesh_broadcast_signal(SIGNAL=drive)",
		);
	});

	test("a question sends what is on screen, the next one also what changed", async ({
		page,
	}) => {
		const bodies = await recordTurns(page);
		await loadProgram(page, SONAR_PROGRAM);
		await openPanel(page);
		await ask(page, "What does my robot do?");

		expect(bodies).toHaveLength(1);
		const { context } = bodies[0];
		expect(context.locale).toBe("en");
		expect(context.robot.id).toBeTruthy();
		expect(context.robot.name).toBe("Leaphy Starling");
		expect(context.program).toContain("controls_repeat_forever()");
		expect(context.program).toContain("controls_if(");
		expect(context.program).toContain("leaphy_sonar_read(");
		expect(context.catalog.length).toBeGreaterThan(0);
		expect(lastMessage(bodies[0])).toBe("What does my robot do?");
		// Nothing was changed since the greeting
		expect(context.programChanges).toBeUndefined();

		await loadProgram(
			page,
			SONAR_PROGRAM.replace(
				'leaphy_serial_print_line(VALUE="close")',
				'leaphy_serial_print_line(VALUE="close")\n      time_delay(UNIT=s, DELAY_TIME_MILI=2)',
			),
		);
		await ask(page, "And now?");

		expect(bodies).toHaveLength(2);
		expect(bodies[1].context.programChanges).toMatch(/^\+ time_delay\(/m);
		expect(bodies[1].context.program).toContain("time_delay(");
	});

	test.describe("a guided project", () => {
		test.beforeEach(async ({ page }) => {
			await startGuide(page);
		});

		test("step 1 shows the path, the task and one lesson with animation and wiring", async ({
			page,
		}) => {
			await expect(page.getByTestId("helprobot-plan")).toHaveText(
				"Stop before the wall",
			);

			// The path has one stop per step, and the robot has done none of them yet
			const bar = guide(page).getByRole("progressbar");
			await expect(bar).toHaveAttribute("aria-valuemin", "0");
			await expect(bar).toHaveAttribute("aria-valuemax", "5");
			await progress(page, 0);
			await expect(stops(page)).toHaveCount(5);
			await expect(stop(page, 1)).toHaveAccessibleName(
				"1. Plug in the distance sensor",
			);
			await expect(stop(page, 1)).toHaveAttribute("aria-current", "step");
			await expect(stop(page, 1)).toBeEnabled();
			// Steps that are not reached yet can't be opened
			for (const number of [2, 3, 4, 5])
				await expect(stop(page, number)).toBeDisabled();

			await stepOf(page, 1);
			await expect(
				guide(page).getByRole("heading", {
					name: "Plug in the distance sensor",
				}),
			).toBeVisible();
			await expect(textbox(page)).toHaveAttribute(
				"placeholder",
				"Ask about this step",
			);

			// The task stays pinned
			const task = page.getByTestId("helprobot-task");
			await expect(task).toContainText("Your task");
			await expect(task).toContainText(
				"Plug the distance sensor into the connector in the picture.",
			);

			// The step moves on with a button, and offers a hint; no block check yet
			await expect(page.getByTestId("helprobot-did-this")).toHaveText(
				/I did this/,
			);
			await expect(page.getByTestId("helprobot-hint")).toHaveText(
				/Give me a hint/,
			);
			await expect(page.getByTestId("helprobot-check")).toHaveCount(0);
			await expect(guide(page).getByRole("status")).toHaveCount(0);
			await expect(
				guide(page).getByRole("button", { name: "Show the whole chat" }),
			).toBeVisible();
			await expect(page.getByTestId("helprobot-stop-guide")).toBeVisible();

			// The animation card shows the robot's three steps, one of them lit
			const texts = [
				"Trig on pin 7 sends out a click of sound.",
				"The sound bounces off the wall in front of your robot.",
				"Echo on pin 8 hears it return: the longer it took, the further the wall.",
			];
			for (const text of texts)
				await expect(guide(page).getByText(text)).toBeVisible();
			const card = guide(page)
				.getByText(texts[0])
				.locator("xpath=ancestor::section[1]");
			await expect(card.getByRole("listitem")).toHaveCount(3);
			await expect(card.locator('li[aria-current="step"]')).toHaveCount(1);
			await expect(
				card.getByRole("button", { name: "Hide explanation" }),
			).toHaveAttribute("aria-expanded", "true");

			// And the wiring diagram is drawn
			await expect(wiring(page)).toHaveCount(1);
			const canvas = wiring(page).locator("canvas");
			await expect
				.poll(async () => {
					const box = await canvas.boundingBox();
					return box ? Math.min(box.width, box.height) : 0;
				})
				.toBeGreaterThan(0);
			await expect(
				wiring(page).getByText("We couldn't draw this wiring"),
			).toBeHidden();
			await expect(snippets(page)).toHaveCount(0);

			const robot = guide(page).getByTestId("helprobot-robot");
			await expect(robot).toHaveCount(1);
			const order = await robot.evaluate((element) =>
				[...element.children]
					.filter((child) => child.tagName !== "DIALOG")
					.map((child) =>
						child.tagName === "FIGURE"
							? "wiring"
							: child.tagName === "SECTION"
								? "animation"
								: `text: ${(child as HTMLElement).innerText.trim()}`,
					),
			);
			expect(order).toEqual([
				"text: Your distance sensor sees with sound. Watch how:",
				"animation",
				"text: Now plug it in, like this:",
				"wiring",
				"text: Press I did this when it's in.",
			]);
			// In the guide the words are plain lesson text, not speech bubbles
			await expect(robot.locator(":scope > div.bg-surface")).toHaveCount(0);
			await expect(guide(page)).not.toContainText("[[show");
		});

		test("the wiring diagram opens large in a dialog and closes again", async ({
			page,
		}) => {
			const canvas = wiring(page).locator("canvas");
			await expect
				.poll(async () => (await canvas.boundingBox())?.width ?? 0)
				.toBeGreaterThan(0);
			const dialog = page.getByRole("dialog", { name: "How to plug it in" });
			await expect(dialog).toHaveCount(0);

			const enlarge = wiring(page).getByRole("button", {
				name: "Make the wiring diagram bigger",
			});

			await enlarge.first().click();
			await expect(dialog).toBeVisible();
			await expect
				.poll(
					async () =>
						(await dialog.locator("canvas").boundingBox())?.width ?? 0,
				)
				.toBeGreaterThan(0);
			await dialog.getByRole("button", { name: "Close" }).click();
			await expect(dialog).toHaveCount(0);

			// Clicking the diagram itself works too, and one Escape closes it
			await enlarge.last().click();
			await expect(dialog).toBeVisible();
			await page.keyboard.press("Escape");
			await expect(dialog).toHaveCount(0);
			await expect(guide(page)).toBeVisible();
		});

		test("I did this cheers, moves to step 2, and step 1 can be reviewed", async ({
			page,
		}) => {
			await page.getByTestId("helprobot-did-this").click();

			const celebration = cheer(page);
			await expect(celebration).toBeVisible();
			await expect(celebration).toContainText("On to the next step");
			await expect(celebration).toBeHidden({ timeout: 5000 });

			await progress(page, 1);
			await stepOf(page, 2);
			await expect(
				guide(page).getByRole("heading", { name: "Read the distance" }),
			).toBeVisible();
			await expect(page.getByTestId("helprobot-task")).toContainText(
				"Show the distance on the screen with the two blocks below.",
			);
			await expect(snippets(page)).toHaveCount(1);
			await expect(page.getByTestId("helprobot-check")).toBeVisible();
			await expect(page.getByTestId("helprobot-did-this")).toHaveCount(0);
			await expect(stop(page, 2)).toHaveAttribute("aria-current", "step");
			await expect(stop(page, 3)).toBeDisabled();
			// The wiring of step 1 is not in the way of step 2
			await expect(wiring(page)).toHaveCount(0);

			// Step 1 is done: its stop opens it again for reading
			await expect(stop(page, 1)).toBeEnabled();
			await stop(page, 1).click();
			await stepOf(page, 1);
			await expect(page.getByTestId("helprobot-task")).toContainText("Done");
			await expect(wiring(page)).toHaveCount(1);
			await expect(page.getByTestId("helprobot-check")).toHaveCount(0);
			await expect(page.getByTestId("helprobot-did-this")).toHaveCount(0);
			await expect(page.getByTestId("helprobot-hint")).toHaveCount(0);

			await guide(page)
				.getByRole("button", { name: "Back to my step" })
				.click();
			await stepOf(page, 2);
			await expect(snippets(page)).toHaveCount(1);
			await expect(page.getByTestId("helprobot-check")).toBeVisible();
			await expect(
				guide(page).getByRole("button", { name: "Back to my step" }),
			).toHaveCount(0);
		});

		test("Check my blocks gives a hint in the step while the block is missing, and moves on once it is there", async ({
			page,
		}) => {
			await finishStep(page, "helprobot-did-this", 2);

			// Nothing in the program yet
			await page.getByTestId("helprobot-check").click();
			await expect(guide(page)).toContainText("Not quite yet");
			await expect(students(page).last()).toHaveText("Check my blocks");
			await expect(page.getByTestId("helprobot-check")).toBeVisible();
			await expectIdle(page);
			await stepOf(page, 2);
			await progress(page, 1);
			await expect(cheer(page)).toHaveCount(0);
			// The hint stays in the step, next to the blocks it is about
			await expect(snippets(page)).toHaveCount(1);

			// With the sensor block in the program the step is done
			await loadProgram(
				page,
				`leaphy_start() STACK {\n  leaphy_serial_print_value(NAME="distance", VALUE=${SONAR})\n}`,
			);
			await finishStep(page, "helprobot-check", 3);
			await progress(page, 2);
			await expect(
				guide(page).getByRole("heading", {
					name: "Decide when the wall is close",
				}),
			).toBeVisible();
			await expect(snippets(page)).toHaveCount(1);
			// The old hint belongs to step 2
			await expect(guide(page)).not.toContainText("Not quite yet");
		});

		test("a hint and a question stay in the step they are about", async ({
			page,
		}) => {
			await finishStep(page, "helprobot-did-this", 2);

			const bodies = await recordTurns(page);
			await page.getByTestId("helprobot-hint").click();
			await expect(students(page).last()).toHaveText("Give me a hint");
			await expect(guide(page)).toContainText(
				"Look at the blocks in the picture one by one",
			);
			await expect(page.getByTestId("helprobot-hint")).toBeVisible();
			await expectIdle(page);

			expect(bodies).toHaveLength(1);
			expect(lastMessage(bodies[0])).toContain('pressed "Give me a hint"');
			expect(lastMessage(bodies[0])).toContain("Read the distance");
			await stepOf(page, 2);
			await progress(page, 1);

			await textbox(page).fill("Why does my robot spin?");
			await textbox(page).press("Enter");
			await expect(students(page).last()).toHaveText("Why does my robot spin?");
			await expect(robots(page).last()).toContainText("practice help robot");
			await expectIdle(page);

			await expect(guide(page)).toBeVisible();
			await stepOf(page, 2);
			await progress(page, 1);
			await expect(snippets(page)).toHaveCount(1);
			await expect(page.getByTestId("helprobot-check")).toBeVisible();
			await expect(textbox(page)).toHaveAttribute(
				"placeholder",
				"Ask about this step",
			);
			// It was not shown in step 1
			await stop(page, 1).click();
			await expect(
				students(page).filter({ hasText: "Why does my robot spin?" }),
			).toHaveCount(0);
		});

		test("Show the whole chat leads to the chat and back to the step", async ({
			page,
		}) => {
			await guide(page)
				.getByRole("button", { name: "Show the whole chat" })
				.click();

			await expect(guide(page)).toHaveCount(0);
			await expect(students(page)).toHaveText("Make my robot avoid walls");
			await expect(robots(page).first()).toContainText("Hi!");
			await expect(panel(page)).toContainText("Good plan");
			await expect(textbox(page)).toHaveAttribute(
				"placeholder",
				"Ask the help robot",
			);
			// The same lesson, but in speech bubbles
			const robot = robots(page).filter({ has: page.locator("figure") });
			await expect(robot).toHaveCount(1);
			await expect(robot.locator(":scope > div.bg-surface")).toHaveCount(3);
			await expect(panel(page)).not.toContainText("[[show");
			const back = page.getByTestId("helprobot-back-to-guide");
			await expect(back).toHaveText(/Back to my step/);

			await back.click();
			await expect(guide(page)).toBeVisible();
			await expect(back).toHaveCount(0);
			await stepOf(page, 1);
			await expect(page.getByTestId("helprobot-did-this")).toBeVisible();
		});

		test("Stop this guide returns to the chat with the conversation intact", async ({
			page,
		}) => {
			await finishStep(page, "helprobot-did-this", 2);
			await page.getByTestId("helprobot-stop-guide").click();

			await expect(guide(page)).toHaveCount(0);
			await expect(page.getByTestId("helprobot-plan")).toHaveCount(0);
			await expect(page.getByTestId("helprobot-back-to-guide")).toHaveCount(0);
			await expect(textbox(page)).toHaveAttribute(
				"placeholder",
				"Ask the help robot",
			);
			// Everything said so far is still there, from every step
			await expect(students(page)).toHaveText([
				"Make my robot avoid walls",
				"I did this",
			]);
			await expect(robots(page).first()).toContainText("Hi!");
			await expect(panel(page)).toContainText("Good plan");
			await expect(panel(page)).toContainText("Now let's read the sensor");
			await expect(snippets(page)).toHaveCount(1);
			await expect(wiring(page)).toHaveCount(1);

			// The chat carries on as usual
			await ask(page, "Why does my robot spin?");
			await expect(robots(page).last()).toContainText("practice help robot");
			await expect(guide(page)).toHaveCount(0);
		});

		test("all five steps end on the finish screen, and Ask something else leaves it", async ({
			page,
		}) => {
			await finishStep(page, "helprobot-did-this", 2);
			// The mock looks for the sensor, an if and a repeat
			await loadProgram(page, SONAR_PROGRAM);
			await finishStep(page, "helprobot-check", 3);
			await progress(page, 2);
			await finishStep(page, "helprobot-check", 4);
			await progress(page, 3);
			await finishStep(page, "helprobot-check", 5);
			await progress(page, 4);
			await expect(page.getByTestId("helprobot-task")).toContainText(
				"Press Upload to robot and put your robot in front of a wall.",
			);
			await finishStep(page, "helprobot-did-this");

			await progress(page, 5);
			const finished = page.getByTestId("helprobot-finished");
			await expect(finished).toContainText("You did it!");
			await expect(finished).toContainText(
				"Upload your program and watch your robot do the work.",
			);
			await expect(page.getByTestId("helprobot-task")).toHaveCount(0);
			await expect(page.getByTestId("helprobot-check")).toHaveCount(0);
			await expect(page.getByTestId("helprobot-did-this")).toHaveCount(0);
			await expect(page.getByTestId("helprobot-stop-guide")).toHaveCount(0);
			for (const number of [1, 2, 3, 4, 5])
				await expect(stop(page, number)).toBeEnabled();

			await finished
				.getByRole("button", { name: "Ask something else" })
				.click();
			await expect(guide(page)).toHaveCount(0);
			await expect(page.getByTestId("helprobot-finished")).toHaveCount(0);
			await expect(textbox(page)).toHaveAttribute(
				"placeholder",
				"Ask the help robot",
			);
			await expect(students(page).first()).toHaveText(
				"Make my robot avoid walls",
			);
		});
	});

	test("a robot snippet says where its blocks are, and the chip opens that category", async ({
		page,
	}) => {
		await openPanel(page);
		await ask(page, "I'm stuck");

		await expect(snippets(page)).toHaveCount(1);
		await expect(panel(page).getByText("Find these under")).toBeVisible();
		const chip = (name: string) => panel(page).getByRole("button", { name });
		const selected = page.locator(".blocklyToolboxCategoryGroup");
		// The mock's snippet compares the distance sensor with a number
		for (const name of ["Sensors", "Thinkflow", "Numbers"])
			await expect(chip(name)).toBeVisible();

		await chip("Numbers").click();
		await expect(selected).toHaveAttribute(
			"aria-activedescendant",
			"l_numbers",
		);
		await chip("Sensors").click();
		await expect(selected).toHaveAttribute(
			"aria-activedescendant",
			"l_sensors",
		);
		// Only the robot's snippets have chips
		await expect(
			students(page).getByRole("button", { name: "Sensors" }),
		).toHaveCount(0);
	});

	test("the snippet guard rejects a start block and a long snippet without a gap", async ({
		page,
	}) => {
		const delays = (count: number, extra = "") =>
			`${Array.from({ length: count }, () => "time_delay(UNIT=s, DELAY_TIME_MILI=1)").join("\n")}${extra}`;
		const show = (code: string) =>
			hooks(
				page,
				(h, code) => {
					const outcome = h.runTool(
						{ id: "x", name: "show_blocks", args: { code } },
						{
							context: h.context(),
							plan: undefined,
							setPlan() {},
							setSuggestions() {},
						},
					);
					return { result: outcome.result as string, part: outcome.part?.kind };
				},
				code,
			);

		const withStart = await show(`leaphy_start() STACK {\n  ${delays(1)}\n}`);
		expect(withStart.result).toMatch(/^ERROR/);
		expect(withStart.result).toContain("start block");
		expect(withStart.part).toBeUndefined();

		const tooLong = await show(delays(7));
		expect(tooLong.result).toMatch(/^ERROR/);
		expect(tooLong.result).toContain("no gap");
		expect(tooLong.part).toBeUndefined();

		// A few blocks are fine, and so is a long one when the student has a gap to fill
		const small = await show(delays(2));
		expect(small.result).not.toMatch(/^ERROR/);
		expect(small.part).toBe("blocks");
		const withGap = await show(delays(7, "\n___"));
		expect(withGap.result).not.toMatch(/^ERROR/);
		expect(withGap.part).toBe("blocks");
	});

	test("a snippet that fails its check is never shown, the robot tries again", async ({
		page,
	}) => {
		await openPanel(page);
		await ask(page, "show an invalid snippet");

		await expect(panel(page)).not.toContainText("robot_stop_at_wall");
		await expect(snippets(page)).toHaveCount(1);
		await expect(panel(page)).toContainText("Try it like this");

		const transcript: any[] = await hooks(page, (h) => h.transcript());
		const failed = transcript.findIndex(
			(message) =>
				message.role === "tool" &&
				message.name === "show_blocks" &&
				message.content.startsWith("ERROR"),
		);
		expect(failed).toBeGreaterThan(0);
		const again = transcript
			.slice(failed + 1)
			.some(
				(message) =>
					message.role === "assistant" &&
					message.toolCalls?.some((call: any) => call.name === "show_blocks"),
			);
		expect(again).toBe(true);
		// The first call was the invalid one
		const first = transcript
			.slice(0, failed)
			.filter((message) => message.role === "assistant")
			.at(-1);
		expect(JSON.stringify(first.toolCalls)).toContain("robot_stop_at_wall");

		// An answer it writes again takes the place of the failed one
		await ask(page, "invalid snippet, then rewrite it");
		await expect(robots(page).last()).toContainText("Second try:");
		await expect(robots(page).last()).not.toContainText("Try it like this");
	});

	test("blocks written out as text never reach the student", async ({
		page,
	}) => {
		const bodies = await recordTurns(page);
		await openPanel(page);
		await ask(page, "leak some code");

		await expect(panel(page)).toContainText("Put this under your loop:");
		await expect(panel(page)).toContainText("You choose the speed.");
		await expect(panel(page)).not.toContainText("leaphy_original_servo_move");
		await expect(panel(page)).not.toContainText("DIRECTION");

		// The model is told, and doesn't see its own code again
		const transcript = await hooks(page, (h) => h.transcript());
		expect(
			transcript.some(
				(m: any) =>
					m.role === "user" &&
					m.content.includes("typed blocks or a tool call"),
			),
		).toBe(true);
		expect(
			transcript.some(
				(m: any) =>
					m.role === "assistant" &&
					m.content.includes("leaphy_original_servo_move"),
			),
		).toBe(false);
		expect(bodies.length).toBeGreaterThan(0);
	});

	test("code is taken out of text, ordinary words are not", async ({
		page,
	}) => {
		const clean = (text: string) =>
			hooks(page, (h, t) => h.cleanText(t), text) as Promise<{
				text: string;
				leaked: boolean;
			}>;
		for (const code of [
			"leaphy_servo_write(SERVO_PIN=5, SERVO_ANGLE=___)",
			"```\ncontrols_repeat_forever() DO {\n  ___\n}\n```",
			'controls_if(IF0=logic_compare(OP=EQ, A=$x, B="a) {")) DO0 {\n  ___\n} ELSE {\n  ___\n}',
			'show_animation{id: leaphy_tof_get_distance steps: ["a", "b"]}',
			"[animation: leaphy_sonar_read with steps about pin 2]",
		]) {
			const result = await clean(`Before ${code} after.`);
			expect(result.leaked).toBe(true);
			expect(result.text.replace(/\s+/g, " ")).toBe("Before after.");
		}
		for (const words of [
			"Je variabele mijn_snelheid (die je net maakte) is goed.",
			"Roep draai_links() aan.",
			"The distance (in cm) goes in [the gap].",
			"Пояснення: блок (перший) працює.",
		])
			expect(await clean(words)).toEqual({ text: words, leaked: false });

		// Just the name of a block becomes the words on it
		expect((await clean("Use the `leaphy_tof_get_distance` block.")).text).toBe(
			"Use the **Get ToF** block.",
		);
	});

	test("a long conversation keeps working", async ({ page }) => {
		test.setTimeout(120_000);
		const sizes: number[] = [];
		const starts: string[] = [];
		await page.route(TURN, async (route) => {
			const body = route.request().postDataJSON();
			sizes.push(body.messages.length);
			starts.push(body.messages[0].role);
			await route.fulfill({
				contentType: "text/event-stream",
				body: `data: ${JSON.stringify({ type: "text", delta: "Good question." })}\n\ndata: {"type":"done"}\n\n`,
			});
		});
		await openPanel(page);
		for (let i = 1; i <= 45; i++) await ask(page, `question ${i}`);

		await expect(panel(page).getByRole("alert")).toHaveCount(0);
		expect(sizes).toHaveLength(45);
		expect(Math.max(...sizes)).toBeLessThanOrEqual(60);
		expect(starts.every((role) => role === "user")).toBe(true);
		// The student still sees everything
		await expect(students(page)).toHaveCount(45);
	});

	test("the help robot is told how the last upload went", async ({ page }) => {
		const bodies = await recordTurns(page);
		await openPanel(page);
		await ask(page, "hello");
		expect(bodies[0].context.upload).toBeUndefined();
		expect(bodies[0].context.labels.upload).toBe("Upload to robot");

		await hooks(page, (h) =>
			h.uploadFailed("COMPILATION_FAILED", "error: 'speed' was not declared"),
		);
		await ask(page, "my upload failed");
		expect(bodies[1].context.upload).toMatchObject({
			ok: false,
			failedAt: "build",
			current: true,
		});
		expect(bodies[1].context.upload.log).toContain("not declared");

		await loadProgram(page, SONAR_PROGRAM);
		await ask(page, "and now?");
		expect(bodies[2].context.upload.current).toBe(false);
	});

	test("an added extension carries the conversation on, and survives later answers", async ({
		page,
	}) => {
		await openPanel(page);
		await ask(page, "I need a list");
		await expect(panel(page)).toContainText("Lists");
		const add = panel(page).getByRole("button", { name: "Add extension" });
		await add.click();
		await expect(
			panel(page).getByText("Added. The new blocks are in your toolbox."),
		).toBeVisible();
		await expect(add).toHaveCount(0);

		await expect(students(page).last()).toContainText("I added Lists");
		await expectIdle(page);
		await expect(robots(page).last()).toContainText(
			"the new blocks are in your toolbox",
		);

		const enabled = () =>
			hooks(page, (h) =>
				h
					.context()
					.extensions.filter((e: any) => e.state === "enabled")
					.map((e: any) => e.id),
			);
		expect(await enabled()).toContain("l_lists");

		// Answers that check blocks, draw blocks and work out wiring all build
		// blocks off screen. None of that may touch the student's project settings.
		await ask(page, "I'm stuck");
		await expect(snippets(page).first()).toBeVisible();
		await ask(page, "show the wiring");
		await ask(page, "show an invalid snippet");
		await hooks(page, (h) => h.roundTrip());
		expect(await enabled()).toContain("l_lists");

		// The Lists category is still in the toolbox, where the student sees it
		await expect(page.locator("button.category #l_lists")).toBeVisible();
	});

	test("the greeting only talks about what is in the program right now", async ({
		page,
	}) => {
		// A program with parts, then the same editor emptied again
		await loadProgram(page, SONAR_PROGRAM);
		await openPanel(page);
		// The sensor is on pins 7 and 8: the connector is named after one of them
		await expect(robots(page).first()).toContainText(
			/a distance sensor on D[78]\b/,
		);

		// The help robot draws wiring for other parts along the way
		await ask(page, "show the wiring");
		await loadProgram(page, "leaphy_start() STACK { }");
		await panel(page).getByRole("button", { name: "Start a new chat" }).click();

		await expect(robots(page)).toHaveCount(1);
		await expect(robots(page).first()).toContainText("an empty program");
		await expect(robots(page).first()).not.toContainText("distance sensor");
		const context = await hooks(page, (h) => h.context());
		expect(context.wiring).toBe("");
	});

	test("an extension for the other board asks which board is in the robot", async ({
		page,
	}) => {
		const bodies = await recordTurns(page);
		const ble = async () => {
			const { board, extensions } = await hooks(page, (h) => h.context());
			return [board, extensions.find((e: any) => e.id === "l_ble").state];
		};
		await openPanel(page);
		await ask(page, "I want to control it with my phone");

		// The same robot can hold either board: the card asks, it doesn't refuse
		const card = panel(page).getByTestId("helprobot-extension");
		await expect(card).toContainText("Arduino Nano ESP32");
		await expect(panel(page)).not.toContainText("doesn't support");

		// With the other board nothing is added: the help robot thinks along
		await sending(page, () =>
			card
				.getByRole("button", { name: "I have the Arduino Nano", exact: true })
				.click(),
		);
		expect(bodies).toHaveLength(2);
		expect(lastMessage(bodies[1])).toBe(
			"My robot has an Arduino Nano. What can I do instead?",
		);
		await expect(card).not.toContainText("Added");
		expect(await ble()).toEqual([undefined, "needs_board"]);

		await card
			.getByRole("button", { name: "I have the Arduino Nano ESP32" })
			.click();
		await expect(card).toContainText("Added");
		expect(await ble()).toEqual(["Arduino Nano ESP32", "enabled"]);
	});

	test("the animation card starts folded for a simple idea and expands", async ({
		page,
	}) => {
		await openPanel(page);
		await ask(page, "explain my program");

		const card = panel(page).getByRole("region", { name: /repeat/i });
		await expect(card).toBeVisible();
		const steps = card.getByRole("listitem");
		await expect(steps).toHaveCount(0);

		await card.getByRole("button", { name: "Show explanation" }).click();
		await expect(steps).toHaveCount(3);
		await expect(steps.first()).toContainText(
			"Your robot starts at the top of the loop.",
		);
		await expect(
			card.getByRole("button", { name: "Hide explanation" }),
		).toBeVisible();
	});

	const popup = (page: Page) => page.getByTestId("explain-popup");
	const sonarBlock = (page: Page) =>
		page.locator(".blocklyText", { hasText: "Get distance" }).first();
	const explain = async (page: Page) => {
		await sonarBlock(page).click({ button: "right" });
		await page.getByRole("menuitem", { name: "Explain" }).click();
	};

	test("Explain in a block's context menu opens the explanation popup next to the block", async ({
		page,
	}) => {
		const bodies = await recordTurns(page);
		await loadProgram(page, SONAR_PROGRAM);

		await explain(page);

		// The popup explains; the panel stays closed
		await expect(popup(page)).toBeVisible();
		await expect(popup(page)).toContainText("Explanation");
		await expect(popup(page).getByTestId("helprobot-robot")).toContainText(
			"This block keeps doing everything inside it",
		);
		await expect(popup(page)).not.toContainText("[[show");
		await expect(panel(page)).toHaveCount(0);
		await expect(page.locator(".block-spotlight")).toHaveCount(1);

		expect(bodies).toHaveLength(1);
		expect(lastMessage(bodies[0])).toContain("leaphy_sonar_read");
		expect(bodies[0].context.program).toContain("The student is asking about");

		// A follow-up carries on in the panel, once the explanation is complete
		await expect(popup(page).getByTestId("helprobot-robot")).toHaveAttribute(
			"aria-busy",
			"false",
		);
		await popup(page).getByRole("textbox").fill("Why forever?");
		await popup(page).getByRole("textbox").press("Enter");
		await expect(popup(page)).toHaveCount(0);
		await expect(panel(page)).toBeVisible();
		await expect(students(page).last()).toContainText("Why forever?");
		await expect(page.locator(".block-spotlight")).toHaveCount(0);
	});

	test("with the panel open, Explain joins the conversation there", async ({
		page,
	}) => {
		await loadProgram(page, SONAR_PROGRAM);
		await openPanel(page);

		await explain(page);

		await expect(students(page)).toHaveCount(1);
		await expectIdle(page);
		await expect(popup(page)).toHaveCount(0);
		await expect(students(page)).toContainText("What does this block do");
		await expect(
			students(page).getByRole("img", { name: "Blocks from the help robot" }),
		).toBeVisible();
	});

	test("the wand picks a block and explains it", async ({ page }) => {
		await loadProgram(page, SONAR_PROGRAM);
		const wand = page.getByTestId("explain-wand");

		// Escape leaves pick mode again
		await wand.click();
		await expect(
			page.getByText("Click any block to find out what it does"),
		).toBeVisible();
		await page.keyboard.press("Escape");
		await expect(page.getByTestId("explain-pick")).toHaveCount(0);

		await wand.click();
		const box = await sonarBlock(page).boundingBox();
		await page.mouse.move(box.x + 5, box.y + box.height / 2);
		await expect(page.getByText("Explain this one")).toBeVisible();
		await page.mouse.click(box.x + 5, box.y + box.height / 2);

		await expect(page.getByTestId("explain-pick")).toHaveCount(0);
		await expect(popup(page)).toBeVisible();
		await expect(popup(page).getByTestId("helprobot-robot")).toContainText(
			"This block keeps doing everything inside it",
		);

		// Escape closes it, and so does a click outside
		await page.keyboard.press("Escape");
		await expect(popup(page)).toHaveCount(0);
		await explain(page);
		await expect(popup(page)).toBeVisible();
		await page.mouse.click(5, 300);
		await expect(popup(page)).toHaveCount(0);
	});

	test("How this works leads to the help robot's explanation", async ({
		page,
	}) => {
		const bodies = await recordTurns(page);
		await loadProgram(page, SONAR_PROGRAM);

		await sonarBlock(page).click({ button: "right" });
		await page.getByRole("menuitem", { name: "How this works" }).click();
		await page.getByRole("button", { name: "Ask the help robot" }).click();

		// The mock answers an animation question with a follow-up question
		await expect(popup(page).getByTestId("helprobot-robot")).toContainText(
			"What would you like to know",
		);

		expect(bodies).toHaveLength(1);
		expect(lastMessage(bodies[0])).toContain("How this works");
	});

	for (const [name, status] of [
		["can't be reached", undefined],
		["rate limited", 429],
	] as const) {
		test(`an error (${name}) is shown inline and Try again recovers`, async ({
			page,
		}) => {
			await page.route(TURN, (route: Route) =>
				status ? route.fulfill({ status, body: "{}" }) : route.abort("failed"),
			);
			await openPanel(page);
			await ask(page, "Why does my robot spin?");

			await expect(students(page)).toHaveText("Why does my robot spin?");
			const alert = panel(page).getByRole("alert");
			await expect(alert).toContainText(
				status
					? "That's a lot of questions in a short time"
					: "The help robot can't be reached right now",
			);
			await expect(
				alert.getByRole("button", { name: "Try again" }),
			).toBeVisible();

			await page.unroute(TURN);
			await alert.getByRole("button", { name: "Try again" }).click();
			await expect(panel(page).getByRole("alert")).toHaveCount(0);
			await expectIdle(page);
			await expect(robots(page).last()).toContainText("practice help robot");
			// The question was not asked twice
			await expect(students(page)).toHaveCount(1);
		});
	}

	test("stop ends a slow answer", async ({ page }) => {
		let release: () => void = () => {};
		const gate = new Promise<void>((resolve) => {
			release = resolve;
		});
		await page.route(TURN, async (route) => {
			await gate;
			await route.continue().catch(() => {});
		});

		await openPanel(page);
		await textbox(page).fill("Tell me about my robot");
		await textbox(page).press("Enter");

		await expect(
			page.locator('[data-testid="helprobot-robot"][aria-busy="true"]'),
		).toHaveCount(1);
		await panel(page).getByRole("button", { name: "Stop answering" }).click();

		await expectIdle(page);
		await expect(
			panel(page).getByRole("button", { name: "Stop answering" }),
		).toHaveCount(0);
		await expect(panel(page).getByRole("alert")).toHaveCount(0);
		await expect(students(page)).toHaveText("Tell me about my robot");

		release();
		await page.unroute(TURN, { behavior: "ignoreErrors" });
	});

	test("the conversation survives closing the panel, and a new chat starts over", async ({
		page,
	}) => {
		await openPanel(page);
		await ask(page, "Show the wiring");
		await expect(students(page)).toHaveText("Show the wiring");
		const answers = await robots(page).count();
		expect(answers).toBeGreaterThan(1);

		await panel(page).getByRole("button", { name: "Close" }).click();
		await expect(panel(page)).toHaveCount(0);
		await page.getByTestId("helprobot-toggle").click();
		await expect(panel(page)).toBeVisible();
		await expect(students(page)).toHaveText("Show the wiring");
		await expect(robots(page)).toHaveCount(answers);

		await panel(page).getByRole("button", { name: "Start a new chat" }).click();
		await expect(students(page)).toHaveCount(0);
		await expect(robots(page)).toHaveCount(1);
		await expect(robots(page).first()).toContainText("Hi!");
	});
});

test.describe("availability", () => {
	test.beforeEach(goToHomePage);

	test("shown for the Leaphy Starling and hidden in code mode", async ({
		page,
	}) => {
		await startWith(page, "Leaphy Starling");
		await expect(page.getByTestId("helprobot-toggle")).toBeVisible();

		await page.getByRole("button", { name: "Code" }).first().click();
		await expect(page.getByTestId("helprobot-toggle")).toHaveCount(0);
	});

	test("not shown for the Arduino Uno", async ({ page }) => {
		await selectRobot(page, "Arduino Uno");
		await expect(
			page.getByRole("button", { name: "Upload to robot" }),
		).toBeVisible();
		await expect(page.getByTestId("helprobot-toggle")).toHaveCount(0);
	});

	test("knows the parts of the Leaphy Original", async ({ page }) => {
		await startWith(page, "Leaphy Original");
		const result = await hooks(page, (h) => h.catalogRoundTrip());
		expect(result.failures).toEqual([]);

		await loadProgram(
			page,
			`leaphy_start() STACK {
  leaphy_original_move_motors(MOTOR_DIRECTION=1, MOTOR_SPEED=100)
  leaphy_original_set_led(LED_RED=255, LED_GREEN=0, LED_BLUE=0)
}`,
		);
		const { wiring, extensions } = await hooks(page, (h) => h.context());
		expect(wiring).toContain("part motor-left is motor-left");
		expect(wiring).toContain("motor-left:+ <-> motor-board:A+");
		expect(wiring).toContain("motor-right:- <-> motor-board:B-");
		expect(wiring).toContain("board:5 <-> rgb:R");
		expect(extensions.length).toBeGreaterThan(0);
		// What the help robot reads, it can write as well
		expect(
			await hooks(page, (h, wiring) => h.circuitRoundTrip(wiring), wiring),
		).toBe(wiring);

		await openPanel(page);
		await expect(robots(page).first()).toContainText(
			"your program uses the motors and an RGB light on D5",
		);
	});

	test("uses the names of the parts of the Leaphy Flitz, without extensions", async ({
		page,
	}) => {
		await startWith(page, "Leaphy Flitz");
		const result = await hooks(page, (h) => h.catalogRoundTrip());
		expect(result.failures).toEqual([]);

		await loadProgram(
			page,
			`leaphy_start() STACK {
  controls_if(IF0=logic_compare(OP=EQ, A=leaphy_flitz_nano_read_stomach_sensor(), B=1)) DO0 {
    leaphy_flitz_led(FLITZ_LED_R=255, FLITZ_LED_G=0, FLITZ_LED_B=0)
    leaphy_servo_write(SERVO_PIN=3, SERVO_ANGLE=90)
  }
}`,
		);
		const { wiring, extensions } = await hooks(page, (h) => h.context());
		expect(wiring).toContain("belly-sensor:Out");
		expect(wiring).toContain("board:D11 <-> nose-light:R");
		expect(extensions).toEqual([]);
		expect(
			await hooks(page, (h, wiring) => h.circuitRoundTrip(wiring), wiring),
		).toBe(wiring);
		// Its shield has no connector for the I2C add-on or the motor board
		for (const part of ["i2c-addon:VCC", "motor-board:A+"]) {
			const error = await hooks(
				page,
				(h, part) => {
					try {
						h.circuitRoundTrip(
							`part x is ultrasonic\ncable ${part} <-> x:VCC, board:D2 <-> x:GND`,
						);
					} catch (e) {
						return String(e);
					}
				},
				part,
			);
			expect(error).toContain("Unknown part");
		}

		await openPanel(page);
		for (const part of ["the belly sensor on D2", "the nose light", "the arm"])
			await expect(robots(page).first()).toContainText(part);
	});

	test("shown for the Arduino Nano, whose catalog round-trips too", async ({
		page,
	}) => {
		await startWith(page, "Arduino Nano");
		await expect(page.getByTestId("helprobot-toggle")).toBeVisible();
		const result = await hooks(page, (h) => h.catalogRoundTrip());
		expect(result.count).toBeGreaterThan(50);
		expect(result.failures).toEqual([]);
	});
});

test.describe("languages", () => {
	async function startIn(
		page: Page,
		language: string,
		start: string,
		fresh: string,
	) {
		await page.goto("/", { waitUntil: "commit" });
		await page.getByRole("button", { name: language }).click();
		await page.getByRole("button", { name: start }).click();
		await page.getByRole("button", { name: fresh }).click();
		await startWith(page, "Leaphy Starling");
	}

	for (const [code, language, start, fresh, title, placeholder, hello] of [
		[
			"nl",
			"Nederlands",
			"Aan de slag!",
			"Iets nieuws beginnen",
			"Hulprobot",
			"Vraag het de hulprobot",
			"Hoi!",
		],
		[
			"ua",
			"Українська",
			"Почнімо!",
			"Почати щось нове",
			"Робот-помічник",
			"Запитай робота-помічника",
			"Привіт!",
		],
	] as const) {
		test(`the panel speaks ${language} and asks in ${code}`, async ({
			page,
		}) => {
			const bodies = await recordTurns(page);
			await startIn(page, language, start, fresh);
			await openPanel(page);

			await expect(
				panel(page).getByRole("heading", { name: title }),
			).toBeVisible();
			await expect(textbox(page)).toHaveAttribute("placeholder", placeholder);
			await expect(robots(page).first()).toContainText(hello);

			await ask(page, "muur");
			expect(bodies).toHaveLength(1);
			expect(bodies[0].context.locale).toBe(code);
		});
	}

	test("a category's button is named in the student's language", async ({
		page,
	}) => {
		await startIn(page, "Nederlands", "Aan de slag!", "Iets nieuws beginnen");
		await addMesh(page);
		const catalog = () => hooks(page, (h) => h.context().catalog as string);
		expect(await catalog()).toContain(
			'## mesh "Mesh"\nButton "Maak signaal aan": makes a signal',
		);
		expect(await catalog()).toContain(
			'after the student presses "Maak signaal aan" and gives a name',
		);
		await createSignal(page, "Maak signaal aan", "Ok", "rijden");
		expect(await catalog()).not.toContain(
			'Not in the menu yet: these appear after the student presses "Maak signaal aan"',
		);
	});
});
