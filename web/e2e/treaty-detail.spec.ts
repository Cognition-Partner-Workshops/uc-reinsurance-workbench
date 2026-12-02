import { expect, test } from "@playwright/test";
import { getJson, listSubmissions, queueRows, snap, type Submission } from "./helpers";

test("Treaty Detail - opens from the queue and shows layers, cat model and placement", async ({
    page,
    request,
}, testInfo) => {
    const all = await listSubmissions(request);
    let submission: Submission | undefined;
    for (const row of all.items.filter((candidate) => candidate.treatyCount > 0)) {
        const detail = await getJson<Submission>(request, `/api/submissions/${row.id}`);
        if (detail.treaties[0]?.layers.length) {
            submission = detail;
            break;
        }
    }
    expect(submission, "seed data has a treaty with layers").toBeDefined();
    const item = submission!;
    const treaty = submission!.treaties[0]!;

    await page.goto("/submissions");
    await queueRows(page).filter({ hasText: item.reference }).click();
    await expect(page).toHaveURL(new RegExp(`/treaties/${treaty.id}$`));

    await expect(page.getByRole("heading", { level: 1 })).toHaveText(treaty.name);
    await expect(page.locator(".breadcrumb")).toContainText(item.reference);
    await expect(page.locator(".page-header .eyebrow")).toContainText(item.cedentName);

    for (const label of [
        "Total limit",
        "Exhaustion point",
        "Technical premium",
        "Expected loss",
        "Modeled PML 250",
    ]) {
        await expect(page.locator(".stat-card", { hasText: label })).toBeVisible();
    }

    const layers = page.locator("section.card", { hasText: "Layers" });
    await expect(layers.locator(".table-row.layers-grid")).toHaveCount(treaty.layers.length);
    for (const layer of treaty.layers) {
        await expect(layers.getByText(`L${layer.layerNumber}`, { exact: true })).toBeVisible();
    }

    const placement = page.locator("section.card", { hasText: "Placement" });
    await expect(placement).toContainText(item.reference);
    await expect(page.locator("section.card", { hasText: "Cat model" })).toContainText("AAL");
    await snap(page, testInfo, "treaty-detail");

    await page.getByRole("button", { name: "Re-price" }).click();
    await expect(page).toHaveURL(new RegExp(`/treaties/${treaty.id}/pricing$`));
    await expect(page.getByText("Treaty parameters")).toBeVisible();
});
