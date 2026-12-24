import { expect, type Page } from "@playwright/test";
import { goToHomePage, selectRobot, strictTest as test } from "./utils";

test.beforeEach(goToHomePage);

const openHelpTools = (page: Page) =>
	page.getByRole("button", { name: "Help tools" }).click();

/**
 * The address the page loaded a module from. A dev server that has seen edits adds
 * a timestamp to it, and importing it without that gives a second, unused copy.
 */
const loadedModule = (page: Page, path: string) =>
	page.evaluate(
		(path) =>
			performance
				.getEntriesByType("resource")
				.map(({ name }) => name)
				.findLast((name) => new URL(name).pathname === path) ?? path,
		path,
	);

/** What the robot sends over USB while a program with debugging on runs */
async function report(page: Page, debuggers: object[], values: number[][]) {
	const module = await loadedModule(page, "/src/lib/state/serial.svelte.ts");
	await page.evaluate(
		async ([module, debuggers, values]) => {
			const { default: serial } = await import(module);
			const state = serial.log.debugger;
			state.processCommand(["start", ...JSON.stringify(debuggers).split("_")]);
			for (const [id, index, value] of values)
				state.processCommand(["log", `${id}`, `${index}`, `${value}`]);
		},
		[module, debuggers, values] as const,
	);
}

for (const robot of ["Leaphy Original", "Leaphy Starling"]) {
	test(`the ${robot} has a circuit and a debugger`, async ({ page }) => {
		await selectRobot(page, robot);
		await openHelpTools(page);

		await expect(page.getByRole("img", { name: "Circuit" })).toHaveAttribute(
			"src",
			/^data:image\/png/,
		);
		await expect(
			page.getByRole("button", { name: "Open debugger" }),
		).toBeVisible();
	});
}

test("the Leaphy Flitz has a circuit, but nothing that drives to debug", async ({
	page,
}) => {
	await selectRobot(page, "Leaphy Flitz");
	await openHelpTools(page);

	await expect(page.getByRole("img", { name: "Circuit" })).toHaveAttribute(
		"src",
		/^data:image\/png/,
	);
	await expect(page.getByRole("button", { name: "See all" })).toBeVisible();
	await expect(page.getByRole("button", { name: "Open debugger" })).toHaveCount(
		0,
	);
});

test("shields on a loose Nano follow the blocks, and can be added", async ({
	page,
}) => {
	await selectRobot(page, "Arduino Nano");
	await page.waitForFunction(() => {
		try {
			return (window as any).__helprobot.program() !== undefined;
		} catch {
			return false;
		}
	});
	const load = (blocks: string) =>
		page.evaluate(
			(blocks) =>
				(window as any).__helprobot.loadProgram(
					`leaphy_start() STACK {\n${blocks}\n}`,
				),
			blocks,
		);
	const wiring = () =>
		page.evaluate(() => (window as any).__helprobot.context().wiring);
	const print = (value: string) => `leaphy_serial_print_line(VALUE=${value})`;
	const sonar = print("leaphy_sonar_read(TRIG_PIN=DEFAULT, ECHO_PIN=DEFAULT)");
	const i2c = page.getByRole("switch", { name: "I2C shield" });
	const motors = page.getByRole("switch", { name: "Motor shield" });
	const small = page.getByRole("img", { name: "Circuit" });
	const large = page.locator("canvas:visible");
	const image = () =>
		large.evaluate((canvas: HTMLCanvasElement) => canvas.toDataURL());

	// The switches are only on the enlarged circuit, not in the help tools
	await load(sonar);
	await openHelpTools(page);
	await expect(small).toHaveAttribute("src", /^data:image/);
	await expect(page.getByRole("switch")).toHaveCount(0);
	await small.click({ force: true });
	await expect(small).toHaveCount(0);
	await expect(i2c).not.toBeChecked();
	await expect(motors).not.toBeChecked();
	expect(await wiring()).toContain("board:17 <-> ultrasonic-17-16:TRIG");
	// A canvas is 300 wide until the circuit is drawn on it
	await expect(large).not.toHaveJSProperty("width", 300);
	const bare = await image();

	// The choice changes the drawing and moves the distance sensor to the shield
	await i2c.click();
	await expect(i2c).toBeChecked();
	await expect.poll(image).not.toBe(bare);
	expect(await wiring()).toContain("i2c-addon:TRIG <-> ultrasonic-17-16:TRIG");

	// It is part of the project
	const module = await loadedModule(page, "/src/lib/state/workspace.svelte.ts");
	const saved = () =>
		page.evaluate(async (module) => {
			const { default: workspace } = await import(module);
			return JSON.parse(workspace.serialize()).shields;
		}, module);
	expect(await saved()).toEqual({ i2c: true, motors: false });
	await i2c.click();
	await expect.poll(image).toBe(bare);
	expect(await saved()).toBeUndefined();

	// A shield that the blocks need can't be taken off
	await load(
		`${sonar}\nleaphy_original_move_motors(MOTOR_DIRECTION=1, MOTOR_SPEED=100)\ni2c_use_channel(CHANNEL=2) DO {\n${print("leaphy_tof_get_distance()")}\n}`,
	);
	for (const shield of [i2c, motors]) {
		await expect(shield).toBeChecked();
		await expect(shield).toBeDisabled();
	}
	expect(await wiring()).toContain("i2c-addon:TRIG <-> ultrasonic-17-16:TRIG");
	expect(await wiring()).toContain("motor-left:+ <-> motor-board:A+");
	const all = await wiring();
	expect(
		await page.evaluate(
			(all) => (window as any).__helprobot.circuitRoundTrip(all),
			all,
		),
	).toBe(all);
});

test("a robot has its own boards, without switches for them", async ({
	page,
}) => {
	await selectRobot(page, "Leaphy Starling");
	await openHelpTools(page);
	const small = page.getByRole("img", { name: "Circuit" });
	await expect(small).toHaveAttribute("src", /^data:image/);
	await small.click({ force: true });
	await expect(small).toHaveCount(0);
	await expect(page.locator("canvas:visible")).toBeVisible();
	await expect(page.getByRole("switch")).toHaveCount(0);
});

test("the debugger shows the DC motors in percent of full speed", async ({
	page,
}) => {
	await selectRobot(page, "Leaphy Original");
	await openHelpTools(page);
	await page.getByRole("button", { name: "Open debugger" }).click();
	const module = await loadedModule(
		page,
		"/src/lib/domain/blockly/debugging.svelte.ts",
	);
	await page.evaluate(async (module) => {
		const { default: debugging } = await import(module);
		debugging.debugging = true;
	}, module);

	const motors = {
		id: 0,
		type: "motors",
		values: 2,
		max: 255,
		name: "Motors",
	};
	await report(
		page,
		[motors],
		[
			[0, 0, 255],
			[0, 1, -255],
		],
	);
	await expect(page.getByText("L: 100%")).toBeVisible();
	await expect(page.getByText("R: 100%")).toBeVisible();
	await expect(page.getByText("Forward", { exact: true })).toBeVisible();

	await report(page, [motors], [[0, 0, -127]]);
	await expect(page.getByText("L: -50%")).toBeVisible();
});
