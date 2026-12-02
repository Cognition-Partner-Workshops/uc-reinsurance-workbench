import { afterEach, describe, expect, it, vi } from "vitest";

const init = vi.fn();

vi.mock("@sentry/react", () => ({
    init,
    reactRouterV6BrowserTracingIntegration: vi.fn(() => "tracing"),
    replayIntegration: vi.fn(() => "replay"),
}));

describe("initSentry", () => {
    afterEach(() => {
        vi.unstubAllEnvs();
        vi.resetModules();
        init.mockReset();
    });

    it("does nothing without a DSN", async () => {
        vi.stubEnv("VITE_SENTRY_DSN", "");
        const { initSentry, sentryEnabled } = await import("./sentry");

        initSentry();

        expect(sentryEnabled).toBe(false);
        expect(init).not.toHaveBeenCalled();
    });

    it("initialises Sentry with the configured DSN and no PII", async () => {
        vi.stubEnv("VITE_SENTRY_DSN", "https://key@example.ingest.sentry.io/1");
        vi.stubEnv("VITE_SENTRY_ENVIRONMENT", "staging");
        const { initSentry, sentryEnabled } = await import("./sentry");

        initSentry();

        expect(sentryEnabled).toBe(true);
        expect(init).toHaveBeenCalledWith(
            expect.objectContaining({
                dsn: "https://key@example.ingest.sentry.io/1",
                environment: "staging",
                release: "reinsurance-workbench-web",
                integrations: ["tracing", "replay"],
                sendDefaultPii: false,
            }),
        );
    });
});
