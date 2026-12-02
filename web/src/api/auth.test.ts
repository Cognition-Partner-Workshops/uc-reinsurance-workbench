import { beforeEach, describe, expect, it, vi } from "vitest";
import { getAccessToken, setAccessToken, subscribeAccessToken } from "./auth";
import { api } from "./client";

vi.mock("../sentry", () => ({ sentryEnabled: false }));

describe("api client authentication", () => {
    beforeEach(() => {
        setAccessToken(null);
    });

    it("sends the access token as a bearer header", async () => {
        const fetchMock = vi.fn().mockResolvedValue(new Response("[]"));
        vi.stubGlobal("fetch", fetchMock);
        setAccessToken("  token-123  ");

        await api("/api/cedents");

        expect(fetchMock.mock.calls[0][1].headers.Authorization).toBe("Bearer token-123");
        expect(window.sessionStorage.getItem("reinsurance.accessToken")).toBe("token-123");
    });

    it("sends no authorization header when signed out", async () => {
        const fetchMock = vi.fn().mockResolvedValue(new Response("[]"));
        vi.stubGlobal("fetch", fetchMock);

        await api("/api/cedents");

        expect(fetchMock.mock.calls[0][1].headers).not.toHaveProperty("Authorization");
    });

    it("signs out and notifies subscribers when the API returns 401", async () => {
        vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("", { status: 401 })));
        setAccessToken("expired-token");
        const listener = vi.fn();
        const unsubscribe = subscribeAccessToken(listener);

        await expect(api("/api/cedents")).rejects.toMatchObject({ status: 401 });

        expect(getAccessToken()).toBeNull();
        expect(window.sessionStorage.getItem("reinsurance.accessToken")).toBeNull();
        expect(listener).toHaveBeenCalledTimes(1);
        unsubscribe();
    });

    it("keeps the token on other client errors", async () => {
        vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("", { status: 403 })));
        setAccessToken("viewer-token");

        await expect(api("/api/treaties/1/bind", { method: "POST", body: "{}" })).rejects.toMatchObject({ status: 403 });

        expect(getAccessToken()).toBe("viewer-token");
    });
});
