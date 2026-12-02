import { fireEvent, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Route, Routes } from "react-router-dom";
import { describe, expect, it } from "vitest";
import {
    catModel,
    listItem,
    mockApi,
    pricingResult,
    renderWithProviders,
    treaty,
    type RouteHandler,
} from "../test/harness";
import PricingScreen from "./PricingScreen";

const submission = {
    ...listItem(),
    underwriterAuthorityLimit: 40000000,
    treaties: [],
};

const rules = [
    {
        id: 1,
        code: "MAX_LAYER_LIMIT",
        description: "Max layer",
        active: true,
        kind: 0,
        threshold: 100000000,
    },
    { id: 2, code: "UW_AUTHORITY", description: "Authority", active: true, kind: 4 },
    { id: 3, code: "PORTFOLIO_AGG", description: "Aggregate", active: true, kind: 5 },
    { id: 4, code: "RETIRED_RULE", description: "Retired", active: false, kind: 1, threshold: 1 },
];

function renderPricing(overrides: Record<string, RouteHandler> = {}) {
    const fetchMock = mockApi({
        "/api/treaties/10": treaty(),
        "/api/submissions/1": submission,
        "/api/submissions/1/cat-model": [catModel()],
        "/api/reference/referral-rules": rules,
        "/api/treaties/10/pricing": [pricingResult()],
        ...overrides,
    });
    renderWithProviders(
        <Routes>
            <Route path="/treaties/:id/pricing" element={<PricingScreen />} />
        </Routes>,
        ["/treaties/10/pricing"],
    );
    return fetchMock;
}

const posts = (fetchMock: ReturnType<typeof mockApi>) =>
    fetchMock.mock.calls
        .filter(([, init]) => init?.method === "POST")
        .map(([input]) => String(input));

describe("PricingScreen", () => {
    it("shows the saved quote and binds a treaty that is within authority", async () => {
        const fetchMock = renderPricing({
            "POST /api/treaties/10/bind": treaty({ status: 2 }),
        });

        expect(
            await screen.findByRole("heading", { name: "Meridian Cat XoL" }),
        ).toBeInTheDocument();
        expect(await screen.findByText("$2,400,000")).toBeInTheDocument();
        expect(screen.getByText(/Saved quote · Calculated 2 Mar 2026/)).toBeInTheDocument();
        expect(screen.getAllByText("9.60%").length).toBeGreaterThan(0);
        expect(await screen.findByText("Within authority")).toBeInTheDocument();
        expect(screen.getByText("Evaluated on save.")).toBeInTheDocument();
        expect(screen.queryByText("RETIRED_RULE")).not.toBeInTheDocument();

        await userEvent.click(screen.getByRole("button", { name: "Bind treaty" }));
        await waitFor(() => expect(posts(fetchMock)).toContain("/api/treaties/10/bind"));
    });

    it("previews edited terms and refers a layer above the underwriter's authority", async () => {
        const fetchMock = renderPricing();
        await screen.findByText("$2,400,000");
        await screen.findByText("Within authority");

        fireEvent.change(screen.getByLabelText(/^Limit/), { target: { value: "200000000" } });

        expect(
            screen.getByText(/Preview — server pricing uses saved layer terms/),
        ).toBeInTheDocument();
        expect(screen.queryByText("$2,400,000")).not.toBeInTheDocument();
        expect(screen.getByText("Referral required")).toBeInTheDocument();
        expect(
            screen.getByText("Layer exceeds the maximum layer limit of $100M."),
        ).toBeInTheDocument();
        expect(screen.getByText("Layer exceeds the underwriter's authority.")).toBeInTheDocument();

        await userEvent.click(screen.getByRole("button", { name: "Refer for approval" }));
        expect(screen.getByText("Referred to Tomas Keller.")).toBeInTheDocument();
        expect(posts(fetchMock)).toEqual([]);

        await userEvent.click(screen.getByRole("button", { name: "Reset to layer" }));
        expect(screen.queryByText(/Preview — server pricing/)).not.toBeInTheDocument();
        expect(screen.getByText("$2,400,000")).toBeInTheDocument();
        expect(screen.getByRole("button", { name: "Bind treaty" })).toBeInTheDocument();
    });

    it("blocks binding when the attachment equals the portfolio PML 250", async () => {
        renderPricing();
        await screen.findByText("$2,400,000");

        fireEvent.change(screen.getByLabelText(/^Attachment point/), {
            target: { value: "300000000" },
        });

        expect(screen.getByText("Pricing failed")).toBeInTheDocument();
        expect(screen.queryByText("Premium build-up")).not.toBeInTheDocument();
        expect(
            screen.getByRole("button", { name: /Bind treaty|Refer for approval/ }),
        ).toBeDisabled();
    });

    it("falls back to a client-side preview for a layer with no saved quote", async () => {
        renderPricing();
        await screen.findByText("$2,400,000");

        await userEvent.click(screen.getByRole("button", { name: "Layer 2" }));

        expect(screen.getByRole("button", { name: "Layer 2" })).toHaveClass("selected");
        expect(screen.queryByText("$2,400,000")).not.toBeInTheDocument();
        expect(screen.queryByText(/Saved quote/)).not.toBeInTheDocument();
        expect(screen.getByLabelText(/^Limit/)).toHaveValue(50000000);
    });

    it("saves a quote and surfaces a server pricing failure", async () => {
        const fetchMock = renderPricing({
            "POST /api/treaties/10/price": () =>
                new Response(JSON.stringify({ message: "Pricing engine failed." }), {
                    status: 500,
                    headers: { "X-Trace-Id": "trace-42" },
                }),
        });
        await screen.findByText("$2,400,000");

        await userEvent.click(screen.getByRole("button", { name: "Save quote" }));

        expect(await screen.findByText("Pricing engine failed.")).toBeInTheDocument();
        expect(screen.getByText("Status: 500")).toBeInTheDocument();
        expect(screen.getByText("Trace ID: trace-42")).toBeInTheDocument();
        expect(posts(fetchMock)).toEqual(["/api/treaties/10/price"]);
    });

    it("reports unavailable pricing data when no cat model exists", async () => {
        renderPricing({ "/api/submissions/1/cat-model": [] });
        expect(await screen.findByText("Pricing data is unavailable.")).toBeInTheDocument();
    });

    it("shows the treaty load error", async () => {
        renderPricing({
            "/api/treaties/10": () =>
                new Response(JSON.stringify({ message: "Treaty not found." }), { status: 404 }),
        });
        expect(await screen.findByText("Treaty not found.")).toBeInTheDocument();
    });
});
