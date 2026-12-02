import { fireEvent, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Route, Routes } from "react-router-dom";
import { describe, expect, it } from "vitest";
import {
    brokers,
    cedents,
    listItem,
    mockApi,
    paged,
    renderWithProviders,
    treaty,
    underwriters,
    type RouteHandler,
} from "../test/harness";
import SubmissionQueueScreen from "./SubmissionQueueScreen";

const withTreaty = listItem({ id: 1, status: 1 });
const withoutTreaty = listItem({
    id: 2,
    reference: "SUB-2026-0002",
    cedentName: "Gulfstream P&C",
    status: 0,
    treatyCount: 0,
});

function renderQueue(overrides: Record<string, RouteHandler> = {}) {
    const fetchMock = mockApi({
        "/api/submissions?pageSize=100": paged([withTreaty, withoutTreaty]),
        "/api/submissions/1": { ...withTreaty, treaties: [treaty()] },
        "/api/cedents": cedents,
        "/api/reference/brokers": brokers,
        "/api/reference/underwriters": underwriters,
        ...overrides,
    });
    renderWithProviders(
        <Routes>
            <Route path="/submissions" element={<SubmissionQueueScreen />} />
            <Route path="/submissions/:id" element={<div>Submission page</div>} />
            <Route path="/treaties/:id" element={<div>Treaty page</div>} />
        </Routes>,
        ["/submissions"],
    );
    return fetchMock;
}

describe("SubmissionQueueScreen actions", () => {
    it("searches by reference or cedent and shows an empty state", async () => {
        renderQueue();
        await screen.findByText("SUB-2026-0001");
        const search = screen.getByLabelText("Search submissions");

        await userEvent.type(search, "gulfstream");
        expect(screen.queryByText("SUB-2026-0001")).not.toBeInTheDocument();
        expect(screen.getByText("SUB-2026-0002")).toBeInTheDocument();

        await userEvent.type(search, " zzz");
        expect(screen.getByText("No submissions match this filter.")).toBeInTheDocument();
    });

    it("opens the first treaty for a submission that has treaties", async () => {
        renderQueue();
        await userEvent.click(await screen.findByText("SUB-2026-0001"));
        expect(await screen.findByText("Treaty page")).toBeInTheDocument();
    });

    it("opens the submission when the treaty count is stale", async () => {
        renderQueue({ "/api/submissions/1": { ...withTreaty, treaties: [] } });
        await userEvent.click(await screen.findByText("SUB-2026-0001"));
        expect(await screen.findByText("Submission page")).toBeInTheDocument();
    });

    it("opens the submission directly when it has no treaties", async () => {
        const fetchMock = renderQueue();
        await userEvent.click(await screen.findByText("SUB-2026-0002"));
        expect(await screen.findByText("Submission page")).toBeInTheDocument();
        expect(fetchMock.mock.calls.map(([input]) => String(input))).not.toContain(
            "/api/submissions/2",
        );
    });

    it("creates a submission from the modal and opens it", async () => {
        const fetchMock = renderQueue({
            "POST /api/submissions": { ...withoutTreaty, id: 7, treaties: [] },
        });
        await screen.findByText("SUB-2026-0001");

        await userEvent.click(screen.getByRole("button", { name: "+ New submission" }));
        expect(screen.getByRole("heading", { name: "New submission" })).toBeInTheDocument();
        await screen.findByRole("option", { name: "Gulfstream P&C" });
        await screen.findByRole("option", { name: "Crestline Intermediaries" });
        await screen.findByRole("option", { name: "Tomas Keller" });
        await userEvent.selectOptions(screen.getByLabelText("Cedent"), "2");
        await userEvent.selectOptions(screen.getByLabelText("Broker"), "2");
        await userEvent.selectOptions(screen.getByLabelText("Underwriter"), "2");
        fireEvent.change(screen.getByLabelText("Inception"), { target: { value: "2026-04-01" } });
        fireEvent.change(screen.getByLabelText("Expiry"), { target: { value: "2027-03-31" } });
        await userEvent.type(screen.getByLabelText("Notes"), "Renewal");
        await userEvent.click(screen.getByRole("button", { name: "Create submission" }));

        expect(await screen.findByText("Submission page")).toBeInTheDocument();
        const post = fetchMock.mock.calls.find(([, init]) => init?.method === "POST");
        expect(String(post?.[0])).toBe("/api/submissions");
        expect(JSON.parse(String(post?.[1]?.body))).toEqual({
            cedentId: 2,
            brokerId: 2,
            underwriterId: 2,
            inceptionDate: "2026-04-01",
            expiryDate: "2027-03-31",
            notes: "Renewal",
        });
    });

    it("closes the modal without creating a submission", async () => {
        const fetchMock = renderQueue();
        await screen.findByText("SUB-2026-0001");

        await userEvent.click(screen.getByRole("button", { name: "+ New submission" }));
        await userEvent.click(screen.getByRole("button", { name: "Cancel" }));
        expect(screen.queryByRole("heading", { name: "New submission" })).not.toBeInTheDocument();

        await userEvent.click(screen.getByRole("button", { name: "+ New submission" }));
        await userEvent.click(screen.getByRole("button", { name: "×" }));
        expect(screen.queryByRole("heading", { name: "New submission" })).not.toBeInTheDocument();
        expect(fetchMock.mock.calls.some(([, init]) => init?.method === "POST")).toBe(false);
    });

    it("shows the API error when the queue cannot be loaded", async () => {
        renderQueue({
            "/api/submissions?pageSize=100": () =>
                new Response(JSON.stringify({ message: "Queue is unavailable." }), { status: 500 }),
        });
        expect(await screen.findByText("Queue is unavailable.")).toBeInTheDocument();
    });
});
