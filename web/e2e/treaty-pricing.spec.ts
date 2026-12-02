import { expect, test } from "@playwright/test";
import { findPricedTreaty, snap } from "./helpers";

test("Treaty Pricing - preview edits, reset, layer tabs and save quote", async ({
    page,
    request,
}, testInfo) => {
    const { submission, treaty } = await findPricedTreaty(request);

    await page.goto(`/treaties/${treaty.id}/pricing`);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(treaty.name);
    await expect(page.locator(".breadcrumb")).toContainText(submission.reference);
    await expect(page.locator(".layer-tabs button")).toHaveCount(treaty.layers.length);

    const premium = page.locator(".pricing-result strong");
    const limit = page.getByLabel("Limit");
    const layer = treaty.layers[0]!;
    await expect(limit).toHaveValue(String(layer.limit));
    await expect(page.locator(".referral-label")).toHaveText(/Referral required|Within authority/);
    await expect(premium).toBeVisible();
    const original = await premium.textContent();
    await snap(page, testInfo, "pricing-initial");

    await limit.fill(String(layer.limit * 2));
    await expect(page.locator(".preview-label")).toBeVisible();
    await expect(page.locator(".pricing-result .result-meta")).toContainText("Preview");
    await expect(premium).not.toHaveText(original ?? "");
    await snap(page, testInfo, "pricing-preview-edit");

    await page.getByRole("button", { name: "Reset to layer" }).click();
    await expect(page.locator(".preview-label")).toHaveCount(0);
    await expect(limit).toHaveValue(String(layer.limit));

    if (treaty.layers.length > 1) {
        await page.locator(".layer-tabs button", { hasText: "Layer 2" }).click();
        await expect(page.locator(".layer-tabs button.selected")).toHaveText("Layer 2");
        await expect(limit).toHaveValue(String(treaty.layers[1]!.limit));
        await page.locator(".layer-tabs button", { hasText: "Layer 1" }).click();
    }

    const priced = page.waitForResponse(
        (response) =>
            response.url().endsWith(`/api/treaties/${treaty.id}/price`) &&
            response.request().method() === "POST",
    );
    await page.getByRole("button", { name: "Save quote" }).click();
    expect((await priced).status()).toBe(200);
    await expect(page.locator(".pricing-result .result-meta")).toContainText(
        "Saved quote · Calculated",
    );
    await snap(page, testInfo, "pricing-saved-quote");
});
