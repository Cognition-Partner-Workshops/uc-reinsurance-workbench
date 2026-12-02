import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, useLocation } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import SubmissionQueueScreen from "./SubmissionQueueScreen";

const submissions = {
    items: [
        {
            id: 1,
            reference: "SUB-2026-0001",
            status: 0,
            cedentId: 1,
            cedentName: "Meridian Mutual",
            cedentRating: "A+",
            brokerName: "Halcyon Re Brokers",
            underwriterName: "Priya Raman",
            receivedOn: "2026-01-14T00:00:00",
            inceptionDate: "2026-01-01T00:00:00",
            expiryDate: "2026-12-31T00:00:00",
            treatyCount: 1,
        },
        {
            id: 2,
            reference: "SUB-2026-0002",
            status: 3,
            cedentId: 2,
            cedentName: "Gulfstream P&C",
            cedentRating: "A",
            brokerName: "Crestline Intermediaries",
            underwriterName: "Tomas Keller",
            receivedOn: "2026-01-15T00:00:00",
            inceptionDate: "2026-01-01T00:00:00",
            expiryDate: "2026-12-31T00:00:00",
            treatyCount: 1,
        },
    ],
    page: 1,
    pageSize: 100,
    totalCount: 2,
    totalPages: 1,
};

const statusNames = ["Received", "InReview", "Quoted", "Bound", "Declined", "Withdrawn"];

function LocationProbe() {
    const location = useLocation();
    return <div data-testid="location">{location.search}</div>;
}

function renderQueue(initialEntry = "/submissions") {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    return render(
        <QueryClientProvider client={client}>
            <MemoryRouter initialEntries={[initialEntry]}>
                <SubmissionQueueScreen />
                <LocationProbe />
            </MemoryRouter>
        </QueryClientProvider>,
    );
}

describe("SubmissionQueueScreen", () => {
    let fetchMock: ReturnType<typeof vi.fn>;

    beforeEach(() => {
        fetchMock = vi.fn((input: RequestInfo | URL) => {
            const path = String(input);
            if (!path.includes("/submissions?")) {
                return Promise.resolve(new Response("[]", { status: 200 }));
            }
            const status = new URL(path, "http://localhost").searchParams.get("status");
            const items = status
                ? submissions.items.filter((item) => statusNames[item.status] === status)
                : submissions.items;
            const body = { ...submissions, items, totalCount: items.length };
            return Promise.resolve(new Response(JSON.stringify(body), { status: 200 }));
        });
        vi.stubGlobal("fetch", fetchMock);
    });

    it("requests the selected status from the API and writes it to the URL", async () => {
        renderQueue();

        expect(await screen.findByText("SUB-2026-0001")).toBeInTheDocument();
        expect(screen.getByText("SUB-2026-0002")).toBeInTheDocument();
        await userEvent.selectOptions(screen.getByRole("combobox", { name: "Status" }), "Bound");
        await waitFor(() => {
            expect(screen.queryByText("SUB-2026-0001")).not.toBeInTheDocument();
        });
        expect(screen.getByText("SUB-2026-0002")).toBeInTheDocument();
        expect(screen.getByTestId("submission-count")).toHaveTextContent("1 submission");
        expect(screen.getByTestId("location")).toHaveTextContent("?status=Bound");
        expect(fetchMock).toHaveBeenCalledWith(
            "/api/submissions?pageSize=100&status=Bound",
            expect.anything(),
        );
    });

    it("restores the filter from the URL", async () => {
        renderQueue("/submissions?status=received");

        expect(await screen.findByText("SUB-2026-0001")).toBeInTheDocument();
        expect(screen.queryByText("SUB-2026-0002")).not.toBeInTheDocument();
        expect(screen.getByRole("combobox", { name: "Status" })).toHaveDisplayValue("Received");
    });

    it("removes the status parameter when All statuses is selected", async () => {
        renderQueue("/submissions?status=Bound");

        expect(await screen.findByText("SUB-2026-0002")).toBeInTheDocument();
        await userEvent.selectOptions(
            screen.getByRole("combobox", { name: "Status" }),
            "All statuses",
        );
        expect(await screen.findByText("SUB-2026-0001")).toBeInTheDocument();
        expect(screen.getByTestId("location")).toHaveTextContent(/^$/);
    });

    it("ignores an unknown status in the URL", async () => {
        renderQueue("/submissions?status=Pending");

        expect(await screen.findByText("SUB-2026-0001")).toBeInTheDocument();
        expect(screen.getByText("SUB-2026-0002")).toBeInTheDocument();
        expect(screen.getByRole("combobox", { name: "Status" })).toHaveDisplayValue("All statuses");
    });

    it("shows why a new submission was rejected", async () => {
        vi.stubGlobal(
            "fetch",
            vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
                if (init?.method === "POST") {
                    return Promise.resolve(
                        new Response(
                            JSON.stringify({
                                title: "Forbidden",
                                detail: "The underwriter role is required for this operation.",
                            }),
                            { status: 403 },
                        ),
                    );
                }
                const body = String(input).includes("/submissions?") ? submissions : [];
                return Promise.resolve(new Response(JSON.stringify(body), { status: 200 }));
            }),
        );
        const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
        render(
            <QueryClientProvider client={client}>
                <MemoryRouter>
                    <SubmissionQueueScreen />
                </MemoryRouter>
            </QueryClientProvider>,
        );

        await screen.findByText("SUB-2026-0001");
        await userEvent.click(screen.getByRole("button", { name: /New submission/ }));
        await userEvent.click(screen.getByRole("button", { name: "Create submission" }));
        expect(await screen.findByText(/underwriter role is required/)).toBeInTheDocument();
    });
});
