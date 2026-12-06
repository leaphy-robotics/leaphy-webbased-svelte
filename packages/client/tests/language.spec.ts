import { expect, type Page, test } from "@playwright/test";
import { goToHomePage, openExample, selectRobot } from "./utils";

test.beforeEach(goToHomePage);

test("Language", async ({ page }) => {
	await page.getByRole("button", { name: "Leaphy MicroPython" }).click();
	await page.getByRole("button", { name: "More" }).click();
	await page.getByText("Language").click();
	await page.getByText("Nederlands").click();
	await page.getByRole("button", { name: "Mijn projecten" }).click();
	await page.getByText("Verander robot").click();
	await selectRobot(page, "Leaphy Original");
	await expect(page.getByText("Lees afstand")).toBeVisible();
	await expect(page.getByText("Lees anapin")).toBeVisible();
	await page.getByText("Omgeving").click();
	await expect(page.getByText("Lees gas")).toBeVisible();
	await expect(page.getByText("Lees luchtdruk")).toBeVisible();
	await page.locator("#l_numbers").click();
	await expect(page.getByText("willekeurig getal van")).toBeVisible();
	await expect(page.getByText("niet", { exact: true })).toBeVisible();
	await page.getByText("even", { exact: true }).click();
	await page.getByText("priemgetal").click();
	await page.getByRole("button", { name: "Opslaan" }).click();
	await expect(page.getByPlaceholder("Geef een bestandsnaam")).toBeVisible();
	await page.getByRole("button", { name: "Annuleer" }).click();

	// Prevent it from opening a popup requesting the port, act as if nothing gets selected
	await page.evaluate(
		"navigator.serial.requestPort = function() { throw new TypeError('Connection failed') }",
	);
	await page.getByRole("button", { name: "Upload naar robot" }).click();
	// No port is chosen, so the upload fails and the dialog offers to close
	await page.getByRole("button", { name: "Sluiten", exact: true }).click();
});
