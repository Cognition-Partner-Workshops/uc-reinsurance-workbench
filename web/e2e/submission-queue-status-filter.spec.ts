import { expect, test } from "@playwright/test";
import {
    listSubmissions,
    queueRows,
    snap,
    statusLabels,
    statusNames,
    statusSelect,
} from "./helpers";

// KAN-268: Underwriter can filter the Submission Queue by status.

test.describe("KAN-268 Submission Queue status filter", () => {
    test("AC1 - status dropdown filters the queue", async ({ page, request }, testInfo) => {
        const all = await listSubmissions(request);
        const inReview = await listSubmissions(request, "InReview");
        const withdrawn = await listSubmissions(request, "Withdrawn");

        await page.goto("/submissions");
        await expect(statusSelect(page)).toHaveValue("");
        await expect(statusSelect(page).locator("option")).toHaveText([
            "All statuses",
            ...statusLabels,
        ]);
        await expect(queueRows(page)).toHaveCount(all.items.length);

        await statusSelect(page).selectOption({ label: "In review" });
        await expect(queueRows(page)).toHaveCount(inReview.items.length);
        for (const label of await queueRows(page).locator(".status-pill").allTextContents()) {
            expect(label).toBe("In review");
        }
        await snap(page, testInfo, "ac1-in-review");

        await statusSelect(page).selectOption({ label: "Withdrawn" });
        if (withdrawn.totalCount === 0) {
            await expect(page.getByText("No submissions match this filter.")).toBeVisible();
            await expect(queueRows(page)).toHaveCount(0);
        } else {
            await expect(queueRows(page)).toHaveCount(withdrawn.items.length);
        }
        await snap(page, testInfo, "ac1-withdrawn-empty");

        await statusSelect(page).selectOption({ label: "All statuses" });
        await expect(queueRows(page)).toHaveCount(all.items.length);
    });

    test("AC2 - GET /api/submissions filters by status", async ({ request }) => {
        const all = await listSubmissions(request);
        let sum = 0;
        for (const [index, name] of statusNames.entries()) {
            const byName = await listSubmissions(request, name);
            const byLowerName = await listSubmissions(request, name.toLowerCase());
            const byNumber = await listSubmissions(request, String(index));
            for (const result of [byName, byLowerName, byNumber]) {
                expect(result.items.every((item) => item.status === index)).toBe(true);
                expect(result.totalCount).toBe(result.items.length);
            }
            expect(byLowerName.totalCount).toBe(byName.totalCount);
            expect(byNumber.totalCount).toBe(byName.totalCount);
            sum += byName.totalCount;
        }
        expect(all.totalCount).toBe(sum);

        for (const bad of ["Pending", "99", "-1"]) {
            const response = await request.get(`/api/submissions?status=${bad}`);
            expect(response.status(), `status=${bad}`).toBe(400);
            const body = (await response.json()) as { message?: string };
            expect(body.message).toContain("Valid values: Received, InReview, Quoted");
        }
    });

    test("AC3 - filter is kept in the URL across reload, deep link and Back", async ({
        page,
        request,
    }, testInfo) => {
        const quoted = await listSubmissions(request, "Quoted");
        const bound = await listSubmissions(request, "Bound");

        await page.goto("/submissions");
        await statusSelect(page).selectOption({ label: "Quoted" });
        await expect(page).toHaveURL(/\/submissions\?status=Quoted$/);

        await page.reload();
        await expect(statusSelect(page)).toHaveValue("2");
        await expect(queueRows(page)).toHaveCount(quoted.items.length);
        await snap(page, testInfo, "ac3-quoted-after-reload");

        await statusSelect(page).selectOption({ label: "Bound" });
        await expect(page).toHaveURL(/status=Bound$/);
        await page.goBack();
        await expect(page).toHaveURL(/status=Quoted$/);
        await expect(statusSelect(page)).toHaveValue("2");

        await page.goto("/submissions?status=bound");
        await expect(statusSelect(page)).toHaveValue("3");
        await expect(queueRows(page)).toHaveCount(bound.items.length);
        await snap(page, testInfo, "ac3-deep-link-bound");

        await statusSelect(page).selectOption({ label: "All statuses" });
        await expect(page).toHaveURL(/\/submissions$/);
    });

    test("AC4 - filtering is server-side and the count matches the API", async ({
        page,
    }, testInfo) => {
        await page.goto("/submissions");
        await expect(queueRows(page).first()).toBeVisible();

        const responsePromise = page.waitForResponse(
            (response) =>
                response.url().includes("/api/submissions?") &&
                new URL(response.url()).searchParams.get("status") === "Received",
        );
        await statusSelect(page).selectOption({ label: "Received" });
        const response = await responsePromise;
        expect(response.status()).toBe(200);
        const body = (await response.json()) as {
            totalCount: number;
            items: { reference: string; status: number }[];
        };
        expect(body.items.every((item) => item.status === 0)).toBe(true);

        const noun = body.totalCount === 1 ? "submission" : "submissions";
        await expect(page.getByTestId("submission-count")).toHaveText(`${body.totalCount} ${noun}`);
        await expect(queueRows(page)).toHaveCount(body.items.length);

        const target = body.items[body.items.length - 1]!.reference;
        await page.getByLabel("Search submissions").fill(target);
        await expect(queueRows(page)).toHaveCount(1);
        await expect(queueRows(page).first()).toContainText(target);
        await snap(page, testInfo, "ac4-received-plus-search");
    });
});
