import { expect, test } from "@playwright/test";
import { getJson, snap, type Submission } from "./helpers";

test("Submission Detail - status transition Received -> In review -> Quoted", async ({
    page,
    request,
}, testInfo) => {
    const cedents = await getJson<{ id: number; name: string }[]>(request, "/api/cedents");
    const year = new Date().getFullYear() + 1;
    const created = await request.post("/api/submissions", {
        data: {
            cedentId: cedents[0]!.id,
            inceptionDate: `${year}-01-01T00:00:00`,
            expiryDate: `${year}-12-31T00:00:00`,
            notes: "Created by Playwright e2e (status transition)",
        },
    });
    expect(created.status()).toBe(200);
    const submission = (await created.json()) as Submission;

    await page.goto(`/submissions/${submission.id}`);
    const header = page.locator(".page-header");
    const workflow = page.locator("section.card", { hasText: "Workflow" });
    const nextStatus = workflow.getByRole("combobox");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(submission.reference);
    await expect(header.locator(".status-pill")).toHaveText("Received");
    await expect(nextStatus.locator("option")).toHaveText(["In review", "Withdrawn"]);
    await snap(page, testInfo, "detail-received");

    const transition = (status: number) =>
        page.waitForResponse(
            (response) =>
                response.url().endsWith(`/api/submissions/${submission.id}/transition`) &&
                response.request().method() === "POST" &&
                response.request().postDataJSON()?.status === status,
        );

    let response = transition(1);
    await nextStatus.selectOption({ label: "In review" });
    await workflow.getByRole("button", { name: "Transition" }).click();
    expect((await response).status()).toBe(200);
    await expect(header.locator(".status-pill")).toHaveText("In review");
    await expect(nextStatus.locator("option")).toHaveText(["Quoted", "Withdrawn"]);

    response = transition(2);
    await nextStatus.selectOption({ label: "Quoted" });
    await workflow.getByRole("button", { name: "Transition" }).click();
    expect((await response).status()).toBe(200);
    await expect(header.locator(".status-pill")).toHaveText("Quoted");
    await expect(nextStatus.locator("option")).toHaveText(["Bound", "Declined", "Withdrawn"]);
    await snap(page, testInfo, "detail-quoted");

    const persisted = await getJson<Submission>(request, `/api/submissions/${submission.id}`);
    expect(persisted.status).toBe(2);

    await page.reload();
    await expect(header.locator(".status-pill")).toHaveText("Quoted");
});
