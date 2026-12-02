import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { ApiError } from "../api/client";
import { EmptyState, ErrorBanner, PageHeader, Skeleton, StatusPill } from "./Ui";

describe("Ui components", () => {
    it("renders the page header with its actions", () => {
        render(
            <PageHeader eyebrow="Quote" title="Meridian Cat XoL">
                <button>Save</button>
            </PageHeader>,
        );
        expect(screen.getByRole("heading", { name: "Meridian Cat XoL" })).toBeInTheDocument();
        expect(screen.getByText("Quote")).toBeInTheDocument();
        expect(screen.getByRole("button", { name: "Save" })).toBeInTheDocument();
    });

    it("labels submission and treaty statuses from their own enums", () => {
        const { rerender } = render(<StatusPill status={1} />);
        expect(screen.getByText("In review")).toHaveClass("status-in-review");
        rerender(<StatusPill status={2} treaty />);
        expect(screen.getByText("Bound")).toHaveClass("status-bound");
        rerender(<StatusPill status={99} />);
        expect(screen.getByText("Unknown")).toHaveClass("status-draft");
    });

    it("renders a skeleton with the given class", () => {
        const { container } = render(<Skeleton className="skeleton-card" />);
        expect(container.firstChild).toHaveClass("skeleton", "skeleton-card");
    });

    it("shows status and trace id for API errors", () => {
        render(<ErrorBanner error={new ApiError(500, "Pricing failed", "trace-123")} />);
        expect(screen.getByText("Pricing failed")).toBeInTheDocument();
        expect(screen.getByText("Status: 500")).toBeInTheDocument();
        expect(screen.getByText("Trace ID: trace-123")).toBeInTheDocument();
    });

    it("falls back to a generic message for non-Error values", () => {
        render(<ErrorBanner error="boom" />);
        expect(screen.getByText("Something went wrong.")).toBeInTheDocument();
        expect(screen.queryByText(/Status:/)).not.toBeInTheDocument();
        expect(screen.queryByText(/Trace ID:/)).not.toBeInTheDocument();
    });

    it("renders empty state content", () => {
        render(<EmptyState>No exposure data.</EmptyState>);
        expect(screen.getByText("No exposure data.")).toHaveClass("empty-state");
    });
});
