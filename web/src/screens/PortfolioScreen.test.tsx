import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Route, Routes } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";
import {
    catModel,
    listItem,
    mockApi,
    paged,
    pricingResult,
    renderWithProviders,
    treaty,
    type RouteHandler,
} from "../test/harness";
import PortfolioScreen from "./PortfolioScreen";

const boundTreaty = treaty({ id: 10, status: 2, expiryDate: "2099-12-31T00:00:00" });
const quotaShare = treaty({ id: 20, name: "Gulfstream Quota Share", type: 2, submissionId: 2 });

const exposure = (tiv: number) => ({
    summary: {
        totalTiv: tiv,
        byRegion: [],
        byPeril: [
            { perilCode: "WS", perilName: "Windstorm", tiv, sharePct: 0.75 },
            { perilCode: "EQ", tiv: tiv / 4, sharePct: 0.25 },
        ],
        concentration: 0.5,
        pmlToTivRatio: 0.1,
        riskCount: 10,
    },
    records: [],
});

const routes: Record<string, RouteHandler> = {
    "/api/submissions?pageSize=100": paged([
        listItem({ id: 1 }),
        listItem({ id: 2, reference: "SUB-2026-0002", cedentName: "Gulfstream P&C" }),
    ]),
    "/api/submissions/1": { ...listItem({ id: 1 }), treaties: [boundTreaty] },
    "/api/submissions/2": {
        ...listItem({ id: 2, reference: "SUB-2026-0002", cedentName: "Gulfstream P&C" }),
        treaties: [quotaShare],
    },
    "/api/treaties/10/pricing": [
        pricingResult({ treatyLayerId: 101, technicalPremium: 2400000 }),
        pricingResult({ treatyLayerId: 102, technicalPremium: 1600000 }),
    ],
    "/api/treaties/20/pricing": [pricingResult({ treatyLayerId: 101, technicalPremium: 900000 })],
    "/api/submissions/1/cat-model": [catModel({ pmL250: 300000000 })],
    "/api/submissions/2/cat-model": [catModel({ regionId: 3, pmL250: 120000000 })],
    "/api/submissions/1/exposure": exposure(800000000),
    "/api/submissions/2/exposure": exposure(400000000),
};

function renderPortfolio(overrides: Record<string, RouteHandler> = {}, lastTreatyId?: number) {
    mockApi({ ...routes, ...overrides });
    const onTreaty = vi.fn();
    renderWithProviders(
        <Routes>
            <Route
                path="/"
                element={<PortfolioScreen lastTreatyId={lastTreatyId} onTreaty={onTreaty} />}
            />
            <Route path="/treaties/:id" element={<div>Treaty page</div>} />
        </Routes>,
    );
    return onTreaty;
}

const kpi = (label: string) => screen.getByText(label).closest(".kpi") as HTMLElement;

describe("PortfolioScreen", () => {
    it("summarises the property cat portfolio and remembers the first treaty", async () => {
        const onTreaty = renderPortfolio();

        expect(await screen.findByText("1 treaties · 2026 year")).toBeInTheDocument();
        expect(kpi("Bound premium")).toHaveTextContent("$4.0M");
        expect(kpi("Bound premium")).toHaveTextContent("1 bound treaties");
        expect(kpi("Quoted pipeline")).toHaveTextContent("0 quoted treaties");
        expect(kpi("Aggregate limit")).toHaveTextContent("$75.0M");
        expect(kpi("Aggregate limit")).toHaveTextContent("Across 2 layers");
        expect(kpi("Portfolio PML 250")).toHaveTextContent("$420M");
        expect(kpi("Renewals")).toHaveTextContent("Expire 31 Dec 2099");
        expect(screen.getAllByText("Meridian Cat XoL")).toHaveLength(2);
        expect(screen.queryByText("Gulfstream Quota Share")).not.toBeInTheDocument();
        expect(screen.getByText("Windstorm")).toBeInTheDocument();
        expect(screen.getByText("$1.20B")).toBeInTheDocument();
        expect(screen.getByText("EQ")).toBeInTheDocument();
        await waitFor(() => expect(onTreaty).toHaveBeenCalledWith(10));
    });

    it("includes other lines and flags partially priced treaties", async () => {
        renderPortfolio({}, 10);
        await screen.findByText("1 treaties · 2026 year");

        await userEvent.click(screen.getByRole("button", { name: "All lines" }));

        expect(screen.getByText("2 treaties · 2026 year")).toBeInTheDocument();
        expect(kpi("Quoted pipeline")).toHaveTextContent("$0.9M");
        expect(kpi("Quoted pipeline")).toHaveTextContent("1 quoted treaties");
        const row = screen.getByText("Gulfstream Quota Share").closest("button") as HTMLElement;
        expect(row).toHaveTextContent("Gulfstream P&C · Quota Share");
        expect(row).toHaveTextContent("Error");
        expect(row).toHaveTextContent("$120M");

        await userEvent.click(screen.getByRole("button", { name: "Property Cat" }));
        expect(screen.queryByText("Gulfstream Quota Share")).not.toBeInTheDocument();
    });

    it("opens a treaty from the table and from the renewals list", async () => {
        const onTreaty = renderPortfolio({}, 99);
        await screen.findByText("1 treaties · 2026 year");
        expect(onTreaty).not.toHaveBeenCalled();

        const [tableRow] = screen
            .getAllByText("Meridian Cat XoL")
            .map((node) => node.closest("button") as HTMLElement);
        await userEvent.click(tableRow);

        expect(onTreaty).toHaveBeenCalledWith(10);
        expect(await screen.findByText("Treaty page")).toBeInTheDocument();
    });

    it("opens a treaty from the upcoming renewals list", async () => {
        const onTreaty = renderPortfolio({}, 99);
        await screen.findByText("1 treaties · 2026 year");

        const renewal = screen.getByText(/^Expires 31 Dec 2099/).closest("button") as HTMLElement;
        expect(renewal).toHaveTextContent("$4.0M");
        await userEvent.click(renewal);

        expect(onTreaty).toHaveBeenCalledWith(10);
        expect(await screen.findByText("Treaty page")).toBeInTheDocument();
    });

    it("shows empty states when there are no submissions", async () => {
        const onTreaty = renderPortfolio({ "/api/submissions?pageSize=100": paged([]) });

        expect(await screen.findByText("No treaties match this view.")).toBeInTheDocument();
        expect(screen.getByText("No exposure data.")).toBeInTheDocument();
        expect(kpi("Renewals")).toHaveTextContent("No bound renewals");
        expect(onTreaty).not.toHaveBeenCalled();
    });

    it("shows the API error when the submissions request fails", async () => {
        renderPortfolio({
            "/api/submissions?pageSize=100": () =>
                new Response(JSON.stringify({ message: "Portfolio is unavailable." }), {
                    status: 503,
                }),
        });
        expect(await screen.findByText("Portfolio is unavailable.")).toBeInTheDocument();
        expect(screen.getByText("Status: 503")).toBeInTheDocument();
    });
});
