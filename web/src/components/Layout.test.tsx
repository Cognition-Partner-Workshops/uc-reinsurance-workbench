import { screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { listItem, mockApi, paged, renderWithProviders, underwriters } from "../test/harness";
import Layout from "./Layout";

const submissions = paged([
    listItem({ id: 1, status: 0 }),
    listItem({ id: 2, status: 1, treatyCount: 0 }),
    listItem({ id: 3, status: 3 }),
    listItem({ id: 4, status: 4 }),
]);

describe("Layout", () => {
    it("shows queue and portfolio counts and the current underwriter's authority", async () => {
        mockApi({
            "/api/submissions?pageSize=100": submissions,
            "/api/reference/underwriters": underwriters,
        });
        renderWithProviders(
            <Layout>
                <p>Screen content</p>
            </Layout>,
        );

        expect(screen.getByText("Screen content")).toBeInTheDocument();
        expect(screen.getByText(/Authority\s+—/)).toBeInTheDocument();
        expect(await screen.findByText(/Authority\s+\$40\.0M/)).toBeInTheDocument();
        const portfolio = screen.getByRole("link", { name: /Portfolio/ });
        expect(portfolio).toHaveTextContent("2");
        expect(portfolio).toHaveClass("active");
        const queue = screen.getByRole("link", { name: /Submissions/ });
        expect(queue).toHaveTextContent("2");
        expect(queue).not.toHaveClass("active");
        expect(screen.getByRole("link", { name: /Treaty detail/ })).toHaveAttribute("href", "/");
        expect(screen.getByRole("link", { name: /Pricing/ })).toHaveAttribute("href", "/");
    });

    it("links to the last treaty and highlights the pricing route", () => {
        mockApi({});
        renderWithProviders(<Layout lastTreatyId={10}>content</Layout>, ["/treaties/10/pricing"]);

        const detail = screen.getByRole("link", { name: /Treaty detail/ });
        const pricing = screen.getByRole("link", { name: /Pricing/ });
        expect(detail).toHaveAttribute("href", "/treaties/10");
        expect(detail).not.toHaveClass("active");
        expect(pricing).toHaveAttribute("href", "/treaties/10/pricing");
        expect(pricing).toHaveClass("active");
        expect(screen.getByRole("link", { name: /Portfolio/ })).not.toHaveClass("active");
    });

    it("highlights treaty detail on a treaty route", () => {
        mockApi({});
        renderWithProviders(<Layout lastTreatyId={10}>content</Layout>, ["/treaties/10"]);
        expect(screen.getByRole("link", { name: /Treaty detail/ })).toHaveClass("active");
        expect(screen.getByRole("link", { name: /Pricing/ })).not.toHaveClass("active");
    });
});
