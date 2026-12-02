import { useState } from "react";
import type { FormEvent } from "react";
import { setAccessToken } from "../api/auth";

export default function SignInScreen() {
    const [value, setValue] = useState("");
    const [error, setError] = useState<string>();
    const [busy, setBusy] = useState(false);

    const submit = async (event: FormEvent) => {
        event.preventDefault();
        const token = value.trim();
        if (!token) return;
        setBusy(true);
        setError(undefined);
        try {
            const response = await fetch("/api/submissions?pageSize=1", {
                headers: { Accept: "application/json", Authorization: `Bearer ${token}` },
            });
            if (response.status === 401) setError("That access token was not accepted.");
            else if (!response.ok) setError("The server could not complete the request. Please try again.");
            else setAccessToken(token);
        } catch {
            setError("The server could not be reached. Please try again.");
        } finally {
            setBusy(false);
        }
    };

    return (
        <main className="sign-in">
            <form className="card sign-in-card" onSubmit={submit}>
                <h1>Reinsurance Workbench</h1>
                <p className="muted">Sign in with the access token issued to you.</p>
                <label>
                    Access token
                    <input
                        type="password"
                        autoComplete="off"
                        value={value}
                        onChange={(event) => setValue(event.target.value)}
                    />
                </label>
                {error && <div className="error-banner" role="alert">{error}</div>}
                <button className="primary-button" type="submit" disabled={busy || !value.trim()}>
                    {busy ? "Signing in…" : "Sign in"}
                </button>
            </form>
        </main>
    );
}
