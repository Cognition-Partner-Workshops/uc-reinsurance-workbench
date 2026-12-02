import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import App from "./App";
import { setAccessToken } from "./api/auth";
import {
    brokers,
    cedents,
    listItem,
    mockApi,
    paged,
    renderWithProviders,
    underwriters,
} from "./test/harness";

function stubApi() {
    mockApi({
        "/api/submissions?pageSize=100": paged([listItem({ id: 1, status: 0, treatyCount: 0 })]),
        "/api/submissions/1": { ...listItem({ id: 1, status: 0, treatyCount: 0 }), treaties: [] },
        "/api/submissions/1/cat-model": [],
        "/api/submissions/1/exposure": {
            summary: {
                totalTiv: 0,
                byRegion: [],
                byPeril: [],
                concentration: 0,
                pmlToTivRatio: 0,
                riskCount: 0,
            },
            records: [],
        },
        "/api/cedents": cedents,
        "/api/reference/brokers": brokers,
        "/api/reference/underwriters": underwriters,
    });
}

describe("App routes", () => {
    beforeEach(() => setAccessToken("test-token"));
    afterEach(() => setAccessToken(null));

    it("renders the portfolio at the root and navigates to the queue from the sidebar", async () => {
        stubApi();
        renderWithProviders(<App />);

        expect(
            await screen.findByRole("heading", { name: "2026 treaty portfolio" }),
        ).toBeInTheDocument();

        await userEvent.click(screen.getByRole("link", { name: /Submissions/ }));

        expect(screen.getByRole("heading", { name: "Submission queue" })).toBeInTheDocument();
        expect(await screen.findByText("SUB-2026-0001")).toBeInTheDocument();
    });

    it("redirects unknown paths to the portfolio", async () => {
        stubApi();
        renderWithProviders(<App />, ["/does-not-exist"]);
        expect(
            await screen.findByRole("heading", { name: "2026 treaty portfolio" }),
        ).toBeInTheDocument();
    });

    it("routes submission URLs to the submission detail screen", async () => {
        stubApi();
        renderWithProviders(<App />, ["/submissions/1"]);
        expect(await screen.findByRole("heading", { name: /SUB-2026-0001/ })).toBeInTheDocument();
    });
});
