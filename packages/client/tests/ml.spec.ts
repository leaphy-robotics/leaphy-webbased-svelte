import { promises as fs } from "node:fs";
import {
	expect,
	type Page,
	type PlaywrightTestArgs,
	test,
} from "@playwright/test";
import { goToHomePage, mockShowOpenFilePicker, selectRobot } from "./utils";

const CLASSES = ["left", "right"];
// The lidar sends 64 values, the digital sensor behind it one
const INPUT_SIZE = 65;

const project = {
	blocks: {
		languageVersion: 0,
		blocks: [
			{
				type: "leaphy_start",
				x: 50,
				y: 50,
				deletable: false,
				inputs: {
					STACK: {
						block: {
							type: "controls_repeat_forever",
							inputs: { DO: { block: { type: "ml_classify" } } },
						},
					},
				},
			},
		],
	},
	extensions: { enabled: ["l_ml"] },
	ml: {
		classes: CLASSES.map((name, index) => ({
			id: name,
			name,
			key: `Digit${index + 1}`,
		})),
		sensors: [
			{ id: "lidar", type: "lidar", settings: { channel: -1 } },
			{ id: "digital", type: "digital", settings: { pin: "2" } },
		],
		datasets: [
			{
				id: "recording",
				date: 0,
				data: Array.from({ length: 60 }, (_, frame) => ({
					input: new Array(INPUT_SIZE).fill(frame % 2),
					detected: CLASSES[frame % 2],
				})),
			},
		],
		modelHeaders: null,
		trainingID: "4236d6be-9274-4877-9f38-b4a6e277624c",
		maxStep: 2,
		confusion: null,
		structure: [
			{ activation: "relu", units: 9 },
			{ activation: "relu", units: 6 },
		],
	},
};

/** Replaces Web Bluetooth with a robot that is always in range */
async function mockBluetooth(page: Page) {
	await page.addInitScript(() => {
		const state = { choosers: 0, disconnects: 0, outcome: "connect" };
		const characteristic = Object.assign(new EventTarget(), {
			startNotifications: async () => {},
			writeValue: async () => {},
		});
		const device = Object.assign(new EventTarget(), {
			gatt: {
				connect: async () => {
					if (state.outcome === "fail")
						throw new DOMException("Connection failed", "NetworkError");
					return {
						getPrimaryService: async () => ({
							getCharacteristic: async () => characteristic,
						}),
					};
				},
				disconnect: () => {
					state.disconnects++;
				},
			},
		});
		Object.defineProperty(navigator, "bluetooth", {
			value: {
				requestDevice: async () => {
					state.choosers++;
					// Keep the chooser open for a moment, like a user would
					await new Promise((resolve) => setTimeout(resolve, 300));
					if (state.outcome === "cancel")
						throw new DOMException(
							"User cancelled the requestDevice() chooser.",
							"NotFoundError",
						);
					return device;
				},
			},
		});
		Object.assign(window, { mockRobot: { state, device } });
	});
}

/** Makes the app believe an Arduino Nano ESP32 is plugged in, no program is sent to it */
async function mockSerial(page: Page) {
	await page.evaluate(() => {
		const port = Object.assign(new EventTarget(), {
			getInfo: () => ({ usbVendorId: 0x2341, usbProductId: 0x0070 }),
			open: async () => {},
			close: async () => {},
			setSignals: async () => {},
			readable: new ReadableStream(),
			writable: new WritableStream(),
		});
		navigator.serial.getPorts = async () => [port as unknown as SerialPort];
	});
}

function robotState(page: Page) {
	return page.evaluate(() => (window as any).mockRobot.state);
}

function setOutcome(page: Page, outcome: "connect" | "cancel" | "fail") {
	return page.evaluate((value) => {
		(window as any).mockRobot.state.outcome = value;
	}, outcome);
}

test.beforeEach(async ({ page }, testInfo) => {
	await mockBluetooth(page);
	await goToHomePage({ page } as PlaywrightTestArgs);
	await selectRobot(page, "Arduino Nano");

	const path = testInfo.outputPath("project.l_nano");
	await fs.writeFile(path, JSON.stringify(project));
	await page.getByRole("button", { name: "My projects" }).click();
	await mockShowOpenFilePicker(page, path);
	await page.getByText("Open", { exact: true }).click();
	await page.getByRole("button", { name: "Open ML" }).click();
});

test("ML - Connects with a single device chooser", async ({ page }) => {
	await page.getByRole("button", { name: /Show examples/ }).click();
	const connect = page.getByRole("button", { name: "Connect", exact: true });

	// Closing the chooser brings the connect button back
	await setOutcome(page, "cancel");
	await connect.click();
	await expect(page.getByText("Looking for your robot…")).toBeVisible();
	await expect(connect).toBeVisible();
	expect((await robotState(page)).choosers).toBe(1);

	// A failed connection explains itself and closes what was opened
	await setOutcome(page, "fail");
	await connect.click();
	await expect(
		page.getByText("We couldn't connect to the robot"),
	).toBeVisible();
	expect(await robotState(page)).toMatchObject({ choosers: 2, disconnects: 1 });

	await setOutcome(page, "connect");
	await page.getByRole("button", { name: "Try again" }).click();
	await expect(page.getByText("Connected to your robot")).toBeVisible();
	expect((await robotState(page)).choosers).toBe(3);

	// Losing the connection can be recovered from
	await page.evaluate(() =>
		(window as any).mockRobot.device.dispatchEvent(
			new Event("gattserverdisconnected"),
		),
	);
	await expect(page.getByText("Connection lost")).toBeVisible();
	await page.getByRole("button", { name: "Reconnect" }).click();
	await expect(page.getByText("Connected to your robot")).toBeVisible();
	expect((await robotState(page)).choosers).toBe(4);
});

test("ML - Converts the model in the browser", async ({ page }, testInfo) => {
	const conversions: string[] = [];
	page.on("request", (request) => {
		if (request.url().includes("/ml/convert")) conversions.push(request.url());
	});

	await page.getByRole("button", { name: /Train the brain/ }).click();
	await page.getByRole("button", { name: "Train", exact: true }).click();
	await expect(page.getByText("The brain is done studying!")).toBeVisible({
		timeout: 30_000,
	});
	await page.getByRole("button", { name: "See results" }).click();

	await mockSerial(page);
	// Follows the program to the worker that compiles it
	await page.evaluate(() => {
		const postMessage = Worker.prototype.postMessage;
		Worker.prototype.postMessage = function (message, ...rest) {
			if (message?.request?.type === "compileSketch") {
				const { sketch } = message.request;
				this.addEventListener("message", ({ data }) => {
					if (data.id !== message.id) return;
					const { error, result } = data;
					(window as any).compiled = { sketch, error, isDone: !!result };
				});
			}
			return postMessage.call(this, message, ...rest);
		};
	});
	await page
		.getByRole("main")
		.getByRole("button", { name: "Upload to robot" })
		.click();
	const compiled = await page.waitForFunction(() => (window as any).compiled);
	const { sketch: source_code, error, isDone } = await compiled.jsonValue();
	await fs.writeFile(testInfo.outputPath("sketch.ino"), source_code);

	expect(conversions).toEqual([]);
	expect(error).toBeUndefined();
	expect(isDone).toBe(true);
	expect(source_code).not.toContain("TensorFlow");
	expect(source_code).toContain(`float ml_input[${INPUT_SIZE}];`);
	expect(source_code).toContain(`ml_input[${INPUT_SIZE - 1}] = `);
	expect(source_code).toContain("ml_predict(ml_input, ml_output);");
});
