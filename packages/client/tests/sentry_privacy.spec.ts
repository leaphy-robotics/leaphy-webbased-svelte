import { inflateSync } from "node:zlib";
import { expect, type Page, test } from "@playwright/test";

/**
 * Students' words must never reach Sentry. This reads everything the page sends
 * there, recordings included, and looks for what was typed and shown.
 */

/** A recording is compressed inside the request: unpack whatever can be unpacked */
function readable(body: Buffer): string {
	let text = body.toString("utf8");
	for (let i = body.indexOf(0x78); i !== -1; i = body.indexOf(0x78, i + 1)) {
		if (![0x01, 0x5e, 0x9c, 0xda].includes(body[i + 1])) continue;
		try {
			text += inflateSync(body.subarray(i)).toString("utf8");
			break;
		} catch {
			// Not where the compressed part starts
		}
	}
	return text;
}

async function collect(page: Page) {
	const sent: string[] = [];
	await page.route("**/api/2/envelope/*", async (route) => {
		const body = route.request().postDataBuffer();
		if (body) sent.push(readable(body));
		await route.fulfill({ status: 200, body: "{}" });
	});
	return sent;
}

test("nothing a student types or reads ends up in Sentry", async ({ page }) => {
	test.setTimeout(90_000);
	const sent = await collect(page);
	await page.route("**/help/turn", (route) =>
		route.fulfill({
			contentType: "text/event-stream",
			body: `data: ${JSON.stringify({ type: "text", delta: "Pelikaan says hello" })}\n\ndata: {"type":"done"}\n\n`,
		}),
	);
	await page.goto("/");
	await page.getByRole("button", { name: "English" }).click();
	await page.getByRole("button", { name: "Let's get started!" }).click();
	await page.getByRole("button", { name: "Start something new" }).click();
	await page.getByRole("button", { name: "Leaphy Starling" }).click();
	await page.getByTestId("helprobot-toggle").click();
	const panel = page.getByTestId("helprobot-panel");
	await panel.getByRole("textbox").fill("My name is Zebrafish Jansen");
	await panel.getByRole("textbox").press("Enter");
	await expect(panel).toContainText("Pelikaan says hello");

	// An error that quotes what it was reading, the way JSON.parse does
	await page.evaluate(() => {
		console.log("Zebrafish in the console");
		setTimeout(() => {
			throw new Error('Could not read "Zebrafish Jansen" here');
		});
	});

	await expect
		.poll(() => sent.some((text) => text.includes("Could not read")), {
			timeout: 20_000,
		})
		.toBe(true);
	// The recording follows the error, and proves the unpacking works
	await expect
		.poll(() => sent.some((text) => text.includes('"tagName"')), {
			timeout: 30_000,
		})
		.toBe(true);

	const everything = sent.join("\n");
	expect(everything).not.toContain("Zebrafish");
	expect(everything).not.toContain("Pelikaan");
	// Text elsewhere in the app is masked too
	expect(everything).not.toContain("Upload to robot");
});
