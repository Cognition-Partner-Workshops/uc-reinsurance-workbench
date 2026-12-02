const storageKey = "reinsurance.accessToken";
const listeners = new Set<() => void>();

function storage(): Storage | undefined {
    try {
        return window.sessionStorage;
    } catch {
        return undefined;
    }
}

let token: string | null = storage()?.getItem(storageKey) ?? null;

export function getAccessToken(): string | null {
    return token;
}

export function setAccessToken(value: string | null) {
    token = value && value.trim() ? value.trim() : null;
    if (token) storage()?.setItem(storageKey, token);
    else storage()?.removeItem(storageKey);
    listeners.forEach((listener) => listener());
}

export function subscribeAccessToken(listener: () => void) {
    listeners.add(listener);
    return () => {
        listeners.delete(listener);
    };
}
