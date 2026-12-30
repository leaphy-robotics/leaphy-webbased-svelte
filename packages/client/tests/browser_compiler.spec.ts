import { createHash } from "node:crypto";
import {
	expect,
	type Page,
	type PlaywrightTestArgs,
	test,
} from "@playwright/test";
import { makeZip } from "../../compiler/test/make-zip";
import manifest from "../../compiler-objects/assets/manifest.json" with {
	type: "json",
};
import { goToHomePage, selectRobot } from "./utils";

const openHomePage = (page: Page) =>
	goToHomePage({ page } as PlaywrightTestArgs);

/** Something that looks like an Arduino Uno, uploading to it doesn't work */
async function mockUno(page: Page) {
	await page.evaluate(() => {
		const port = {
			getInfo: () => ({ usbVendorId: 0x2341, usbProductId: 0x0043 }),
			open: async () => {},
			close: async () => {},
			setSignals: async () => {},
			readable: new ReadableStream(),
			writable: new WritableStream(),
			addEventListener() {},
			removeEventListener() {},
		} as unknown as SerialPort;
		navigator.serial.requestPort = async () => port;
	});
}

/** Collects the parts of the compiler that get downloaded */
function watchAssets(page: Page): string[] {
	const assets: string[] = [];
	page.on("request", (request) => {
		const [, name] = request.url().match(/([\w/]+)\.bin$/) ?? [];
		if (name) assets.push(name);
	});
	return assets;
}

test("only loads the compiler of the connected board", async ({ page }) => {
	const assets = watchAssets(page);
	await openHomePage(page);
	await selectRobot(page, "Leaphy Starling");
	await page.getByRole("button", { name: "Upload to robot" }).waitFor();
	await page.waitForTimeout(500);
	expect(assets).toEqual([]);

	await mockUno(page);
	await page.getByRole("button", { name: "Connect robot" }).click();
	await expect
		.poll(() => assets.filter((name) => name.endsWith("/core")).length)
		.toBe(1);
	expect(assets.join()).toContain("objects/uno/core");
	expect(assets.join()).not.toMatch(/xtensa|nano_nora|libraries/);
});

test("compiles a library of the library manager once", async ({ page }) => {
	const zip = Buffer.from(
		makeZip({
			"Tiny-1.0.0/src/Tiny.h": "int tiny();",
			"Tiny-1.0.0/src/Tiny.cpp":
				'#include <Arduino.h>\n#include "Tiny.h"\nint tiny() { return millis(); }',
		}),
	);
	const release = {
		name: "Tiny",
		author: "Leaphy",
		architectures: ["*"],
		url: "https://downloads.arduino.cc/libraries/Tiny.zip",
	};
	const checksum = createHash("sha256").update(zip).digest("hex");
	const headers = { "access-control-allow-origin": "*" };
	let downloads = 0;
	await page.route("https://downloads.arduino.cc/**", (route) => {
		if (route.request().url() === release.url) {
			downloads++;
			return route.fulfill({ body: zip, headers });
		}
		const libraries = [
			{ ...release, version: "1.0.0", checksum: `SHA-256:${checksum}` },
			{ ...release, name: "Changed", version: "1.0.0", checksum: "SHA-256:0" },
		];
		return route.fulfill({ json: { libraries }, headers });
	});

	await openHomePage(page);
	for (const visit of [1, 2]) {
		if (visit === 2) {
			// It remembers the language
			await page.goto("/");
			await page.getByRole("button", { name: "Start something new" }).click();
		}
		await selectRobot(page, "Leaphy C++");
		await page.getByRole("button", { name: "Library manager" }).click();
		const library = page.locator("article", { hasText: "Tiny" });
		await library.getByRole("button", { name: "Install" }).click();
		await expect(
			library.getByRole("button", { name: "Uninstall" }),
			`visit ${visit}`,
		).toBeVisible({ timeout: 30000 });
	}
	expect(downloads).toBe(1);

	const changed = page.locator("article", { hasText: "Changed" });
	await changed.getByRole("button", { name: "Install" }).click();
	await expect(changed.getByRole("alert")).toContainText("couldn’t download");
});

test("suggests the version of a library that is already compiled", async ({
	page,
}) => {
	let downloads = 0;
	await page.route("https://downloads.arduino.cc/**", (route) => {
		if (!route.request().url().endsWith("library_index.json")) {
			downloads++;
			return route.abort();
		}
		const release = { author: "Leaphy", architectures: ["*"], url: "" };
		const libraries = [
			// Newer than any version that we have
			{ ...release, name: "FastLED", version: "99.0.0" },
			{
				...release,
				name: "FastLED",
				version: manifest.libraries.FastLED.version,
			},
			{ ...release, name: "Other", version: "1.0.0" },
			{ ...release, name: "Other", version: "2.0.0" },
		];
		return route.fulfill({
			json: { libraries },
			headers: { "access-control-allow-origin": "*" },
		});
	});
	await openHomePage(page);
	await selectRobot(page, "Leaphy C++");
	await page.getByRole("button", { name: "Library manager" }).click();

	const other = page.locator("article", { hasText: "Other" });
	await expect(other.getByLabel("Version")).toContainText("2.0.0");
	const fastled = page.locator("article", { hasText: "FastLED" });
	const version = fastled.getByLabel("Version");
	await expect(version).toContainText(manifest.libraries.FastLED.version);

	// Another version can still be chosen
	await version.click();
	await page.getByRole("option", { name: "99.0.0" }).click();
	await expect(version).toContainText("99.0.0");
	await version.click();
	await page
		.getByRole("option", { name: manifest.libraries.FastLED.version })
		.click();

	await fastled.getByRole("button", { name: "Install" }).click();
	await expect(fastled.getByRole("button", { name: "Uninstall" })).toBeVisible({
		timeout: 30000,
	});
	expect(downloads).toBe(0);
});
