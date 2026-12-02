import "@testing-library/jest-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import App from "./App";
import { setAccessToken } from "./api/auth";

function renderApp() {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
        <QueryClientProvider client={client}>
            <MemoryRouter initialEntries={["/submissions"]}>
                <App />
            </MemoryRouter>
        </QueryClientProvider>,
    );
}

function stubApi(validToken: string) {
    const fetchMock = vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
        const headers = (init?.headers ?? {}) as Record<string, string>;
        if (headers.Authorization !== `Bearer ${validToken}`)
            return Promise.resolve(new Response("", { status: 401 }));
        const body = String(input).includes("/submissions?")
            ? { items: [], page: 1, pageSize: 100, totalCount: 0, totalPages: 0 }
            : [];
        return Promise.resolve(new Response(JSON.stringify(body), { status: 200 }));
    });
    vi.stubGlobal("fetch", fetchMock);
    return fetchMock;
}

describe("App sign-in gate", () => {
    beforeEach(() => {
        setAccessToken(null);
    });

    it("shows only the sign-in form and calls no API while signed out", () => {
        const fetchMock = stubApi("good-token");
        renderApp();

        expect(screen.getByLabelText("Access token")).toBeInTheDocument();
        expect(screen.queryByText("Submissions")).not.toBeInTheDocument();
        expect(fetchMock).not.toHaveBeenCalled();
    });

    it("rejects a token the API does not accept", async () => {
        stubApi("good-token");
        renderApp();

        await userEvent.type(screen.getByLabelText("Access token"), "bad-token");
        await userEvent.click(screen.getByRole("button", { name: "Sign in" }));

        expect(await screen.findByRole("alert")).toHaveTextContent("not accepted");
        expect(screen.queryByText("Sign out")).not.toBeInTheDocument();
    });

    it("opens the workbench with a valid token and returns to sign-in on sign out", async () => {
        stubApi("good-token");
        renderApp();

        await userEvent.type(screen.getByLabelText("Access token"), "good-token");
        await userEvent.click(screen.getByRole("button", { name: "Sign in" }));
        await userEvent.click(await screen.findByRole("button", { name: "Sign out" }));

        expect(await screen.findByLabelText("Access token")).toBeInTheDocument();
        expect(window.sessionStorage.getItem("reinsurance.accessToken")).toBeNull();
    });
});
