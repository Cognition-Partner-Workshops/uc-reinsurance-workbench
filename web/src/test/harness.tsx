import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render } from "@testing-library/react";
import type { ReactElement } from "react";
import { MemoryRouter } from "react-router-dom";
import { vi } from "vitest";

export type RouteHandler = unknown | ((init?: RequestInit) => unknown | Response);

/** Stubs fetch with exact-path handlers keyed by "METHOD path" (GET may omit the method). */
export function mockApi(routes: Record<string, RouteHandler>) {
    const fetchMock = vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
        const path = String(input);
        const method = init?.method ?? "GET";
        const handler =
            routes[`${method} ${path}`] ?? (method === "GET" ? routes[path] : undefined);
        if (handler === undefined) {
            return Promise.resolve(
                new Response(JSON.stringify({ message: `No mock for ${method} ${path}` }), {
                    status: 404,
                }),
            );
        }
        const result = typeof handler === "function" ? handler(init) : handler;
        return Promise.resolve(
            result instanceof Response
                ? result
                : new Response(JSON.stringify(result), { status: 200 }),
        );
    });
    vi.stubGlobal("fetch", fetchMock);
    return fetchMock;
}

export function renderWithProviders(ui: ReactElement, initialEntries: string[] = ["/"]) {
    const client = new QueryClient({
        defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
    });
    return {
        client,
        ...render(
            <QueryClientProvider client={client}>
                <MemoryRouter initialEntries={initialEntries}>{ui}</MemoryRouter>
            </QueryClientProvider>,
        ),
    };
}

export const listItem = (overrides: Record<string, unknown> = {}) => ({
    id: 1,
    reference: "SUB-2026-0001",
    status: 1,
    cedentId: 1,
    cedentName: "Meridian Mutual",
    cedentRating: "A+",
    brokerName: "Halcyon Re Brokers",
    underwriterName: "Tomas Keller",
    receivedOn: "2026-01-14T00:00:00",
    inceptionDate: "2026-01-01T00:00:00",
    expiryDate: "2026-12-31T00:00:00",
    treatyCount: 1,
    ...overrides,
});

export const paged = (items: unknown[]) => ({
    items,
    page: 1,
    pageSize: 100,
    totalCount: items.length,
    totalPages: 1,
});

export const layer = (overrides: Record<string, unknown> = {}) => ({
    id: 101,
    layerNumber: 1,
    limit: 25000000,
    attachment: 25000000,
    reinstatements: 1,
    reinstatementPremiumPct: 0.5,
    sharePct: 1,
    currency: "USD",
    ...overrides,
});

export const treaty = (overrides: Record<string, unknown> = {}) => ({
    id: 10,
    name: "Meridian Cat XoL",
    type: 0,
    status: 1,
    currency: "USD",
    submissionId: 1,
    inceptionDate: "2026-01-01T00:00:00",
    expiryDate: "2026-12-31T00:00:00",
    layers: [layer(), layer({ id: 102, layerNumber: 2, limit: 50000000, attachment: 50000000 })],
    ...overrides,
});

export const catModel = (overrides: Record<string, unknown> = {}) => ({
    id: 1,
    regionId: null,
    perilId: null,
    modelVendor: "RMS",
    modelVersion: "v23",
    aal: 9000000,
    expectedLoss: 7500000,
    pmL50: 105000000,
    pmL100: 195000000,
    pmL250: 300000000,
    runOn: "2026-02-15T00:00:00",
    ...overrides,
});

export const pricingResult = (overrides: Record<string, unknown> = {}) => ({
    treatyLayerId: 101,
    technicalPremium: 2400000,
    expectedLoss: 1000000,
    expenseLoad: 300000,
    riskLoad: 700000,
    rateOnLine: 0.096,
    lossCostPct: 0.04,
    profitMarginPct: 0.08,
    referralRequired: false,
    referralReasons: "",
    ourShareLine: 2400000,
    calculatedOn: "2026-03-02T00:00:00",
    ...overrides,
});

export const underwriters = [
    {
        id: 1,
        name: "Priya Raman",
        email: "priya@example.com",
        authorityLimit: 75000000,
        active: true,
    },
    {
        id: 2,
        name: "Tomas Keller",
        email: "tomas@example.com",
        authorityLimit: 40000000,
        active: true,
    },
];

export const cedents = [
    { id: 1, name: "Meridian Mutual", code: "CED-001", country: "US", rating: "A+", active: true },
    { id: 2, name: "Gulfstream P&C", code: "CED-002", country: "US", rating: "A", active: true },
];

export const brokers = [
    { id: 1, name: "Halcyon Re Brokers", active: true },
    { id: 2, name: "Crestline Intermediaries", active: true },
];
