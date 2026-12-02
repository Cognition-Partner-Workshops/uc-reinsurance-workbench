import { defineConfig, devices } from "@playwright/test";

declare const process: { env: Record<string, string | undefined> };

const chromeUserAgent =
    "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

export default defineConfig({
    testDir: "./e2e",
    fullyParallel: false,
    workers: 1,
    retries: 0,
    timeout: 60_000,
    expect: { timeout: 10_000 },
    reporter: [
        ["list"],
        ["html", { outputFolder: "playwright-report", open: "never" }],
        ["json", { outputFile: "playwright-report/results.json" }],
    ],
    outputDir: "test-results",
    use: {
        baseURL: process.env.E2E_BASE_URL ?? "http://localhost:5173",
        userAgent: chromeUserAgent,
        trace: "on",
        video: "on",
        screenshot: "on",
        viewport: { width: 1440, height: 900 },
    },
    projects: [
        { name: "chromium", use: { ...devices["Desktop Chrome"], userAgent: chromeUserAgent } },
    ],
});
