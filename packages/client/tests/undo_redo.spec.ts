import { expect, type Page, test } from "@playwright/test";
import { goToHomePage, openCode, openExample, selectRobot } from "./utils";

test.beforeEach(goToHomePage);

async function undo(page: Page) {
	await page.getByRole("button", { name: "Undo" }).click();
	await new Promise((resolve) => setTimeout(resolve, 10));
}
async function redo(page: Page) {
	await page.getByRole("button", { name: "Redo" }).click();
	await new Promise((resolve) => setTimeout(resolve, 10));
}

test("Undo redo - Deletion", async ({ page }) => {
	await selectRobot(page, "Leaphy Original");
	await openExample(page, "Blink");

	// Delete the repeat forever block
	await page.getByText("repeat forever").click();
	await page
		.locator("svg")
		.filter({ hasText: "Leaphy", hasNotText: "Spark" })
		.press("Delete");
	await expect(page.getByText("repeat forever")).toBeHidden();

	// Test shortcuts once, but the rest of the time use undo/redo buttons to hopefully be less flakey
	await page.keyboard.press("Control+z");
	await expect(page.getByText("repeat forever")).toBeVisible();
	await page.keyboard.press("Control+y");
	await expect(page.getByText("repeat forever")).toBeHidden();
	await undo(page);
	await expect(page.getByText("repeat forever")).toBeVisible();
	await redo(page);
	await expect(page.getByText("repeat forever")).toBeHidden();

	await undo(page);
	await expect(page.getByText("repeat forever")).toBeVisible();
	await page
		.getByText("repeat forever")
		.dragTo(page.locator("g.blocklyTrash"), {
			force: true,
		});
	await new Promise((resolve) => setTimeout(resolve, 10));
	await expect(page.getByText("repeat forever")).toBeHidden();
});

test("Undo redo - Variable change", async ({ page }) => {
	await selectRobot(page, "Leaphy Original");
	await openExample(page, "Blink");

	// Change a boolean
	await page.getByText("true").click();
	await page
		.locator('.blocklyMenuItem[aria-selected="false"]')
		.getByText("false")
		.click();
	await expect(page.getByText("false")).toHaveCount(2);
	await undo(page);
	await expect(page.getByText("false")).toHaveCount(1);
	await redo(page);
	await expect(page.getByText("false")).toHaveCount(2);

	// Change one of the delays
	await page.getByText("1000").first().click();
	await page.getByRole("textbox").fill("123");
	await expect(page.getByText("123", { exact: true })).toBeVisible();
	await page.keyboard.press("ControlOrMeta+z");
	await new Promise((resolve) => setTimeout(resolve, 10));
	await expect(page.getByText("123", { exact: true })).toBeHidden();
	await page.keyboard.press("ControlOrMeta+y");
	await page.keyboard.press("ControlOrMeta+Shift+z");
	await new Promise((resolve) => setTimeout(resolve, 10));
	await expect(page.getByText("123", { exact: true })).toBeVisible();
	await page.getByRole("textbox").press("Enter");

	await expect(page.getByText("123", { exact: true })).toBeVisible();
	await undo(page);
	await expect(page.getByText("123", { exact: true })).toBeHidden();
	await redo(page);
	await expect(page.getByText("123", { exact: true })).toBeVisible();
});

test("Undo redo - Dragging", async ({ page }) => {
	await selectRobot(page, "Leaphy Original");
	await openExample(page, "Blink");
	await openCode(page);

	const repeat = page.getByText("repeat forever");
	const original = await repeat.boundingBox();
	if (!original) throw new Error("repeat forever block is not visible");

	// Drag the repeat block somewhere to the left, disconnecting it
	await page
		.getByText("repeat forever")
		.dragTo(page.getByText("repeat forever"), {
			force: true,
			targetPosition: {
				x: -250,
				y: 0,
			},
		});

	await expect(page.locator(".view-lines")).not.toContainText("delay");

	await undo(page);
	await expect(page.locator(".view-lines")).toContainText("delay");
	await redo(page);
	await expect(page.locator(".view-lines")).not.toContainText("delay");

	// Move it back to exactly where it started, connecting it again
	const moved = await repeat.boundingBox();
	if (!moved) throw new Error("repeat forever block is not visible");
	await page.mouse.move(moved.x + 5, moved.y + 5);
	await page.mouse.down();
	await page.mouse.move(original.x + 5, original.y + 5, { steps: 10 });
	await page.mouse.up();

	await expect(page.locator(".view-lines")).toContainText("delay");
	await undo(page);
	await expect(page.locator(".view-lines")).not.toContainText("delay");
	await redo(page);
	await expect(page.locator(".view-lines")).toContainText("delay");
	await undo(page);
	await expect(page.locator(".view-lines")).not.toContainText("delay");
	await undo(page);
	await expect(page.locator(".view-lines")).toContainText("delay");
});
