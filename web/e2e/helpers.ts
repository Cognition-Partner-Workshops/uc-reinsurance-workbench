import type { APIRequestContext, Page, TestInfo } from "@playwright/test";
import { test as base, expect } from "@playwright/test";

declare const process: { env: Record<string, string | undefined> };

const apiToken = process.env.E2E_API_TOKEN ?? "";

/**
 * The API requires a bearer token (REINSURANCE_API_TOKENS). E2E_API_TOKEN must be an underwriter
 * token: API calls send it as a header and the SPA gets it in sessionStorage, as after sign-in.
 */
export const test = base.extend({
    request: async ({ playwright, baseURL, userAgent }, provide) => {
        expect(apiToken, "E2E_API_TOKEN (underwriter token from REINSURANCE_API_TOKENS)").not.toBe(
            "",
        );
        const context = await playwright.request.newContext({
            baseURL,
            userAgent,
            extraHTTPHeaders: { Authorization: `Bearer ${apiToken}` },
        });
        await provide(context);
        await context.dispose();
    },
    page: async ({ page }, provide) => {
        await page.addInitScript((token) => {
            window.sessionStorage.setItem("reinsurance.accessToken", token);
        }, apiToken);
        await provide(page);
    },
});
export { expect };

export const statusNames = [
    "Received",
    "InReview",
    "Quoted",
    "Bound",
    "Declined",
    "Withdrawn",
] as const;
export const statusLabels = ["Received", "In review", "Quoted", "Bound", "Declined", "Withdrawn"];

export interface SubmissionListItem {
    id: number;
    reference: string;
    status: number;
    cedentName: string;
    treatyCount: number;
}

export interface PagedSubmissions {
    items: SubmissionListItem[];
    totalCount: number;
}

export interface TreatyLayer {
    id: number;
    layerNumber: number;
    limit: number;
    attachment: number;
}

export interface Treaty {
    id: number;
    name: string;
    status: number;
    submissionId: number;
    layers: TreatyLayer[];
}

export interface Submission extends SubmissionListItem {
    treaties: Treaty[];
}

export async function getJson<T>(request: APIRequestContext, path: string): Promise<T> {
    const response = await request.get(path);
    expect(response.status(), `GET ${path}`).toBe(200);
    return (await response.json()) as T;
}

export function listSubmissions(request: APIRequestContext, status?: string) {
    const query = status === undefined ? "" : `&status=${status}`;
    return getJson<PagedSubmissions>(request, `/api/submissions?pageSize=100${query}`);
}

export async function snap(page: Page, testInfo: TestInfo, name: string) {
    const path = testInfo.outputPath(`${name}.png`);
    await page.screenshot({ path, fullPage: true });
    await testInfo.attach(name, { path, contentType: "image/png" });
}

export const queueRows = (page: Page) => page.locator(".table-card .table-row.queue-grid");
export const statusSelect = (page: Page) => page.getByRole("combobox", { name: "Status" });

/** First seeded submission that has a treaty with layers and is not yet bound. */
export async function findPricedTreaty(request: APIRequestContext) {
    const all = await listSubmissions(request);
    for (const item of [...all.items].sort((a, b) => a.id - b.id)) {
        if (!item.treatyCount) continue;
        const submission = await getJson<Submission>(request, `/api/submissions/${item.id}`);
        const treaty = submission.treaties.find((t) => t.layers.length > 0 && t.status !== 2);
        if (treaty) return { submission, treaty };
    }
    throw new Error("No unbound treaty with layers found in seed data.");
}
