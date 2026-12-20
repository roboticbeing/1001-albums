"use client";

import { useState, type FormEvent } from "react";

type AuthMode = "login" | "signup";

export function AuthForm({ initialMode = "login", oauthError = false, returnTo = "/collection" }: { initialMode?: AuthMode; oauthError?: boolean; returnTo?: string }) {
  const [mode, setMode] = useState<AuthMode>(initialMode);
  const isSignup = mode === "signup";
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState(oauthError ? "Could not complete provider sign-in. Check the OAuth setup and try again." : "");
  const [isSubmitting, setIsSubmitting] = useState(false);

  function switchMode(nextMode: AuthMode) {
    setMode(nextMode);
    setError("");
    const url = new URL(window.location.href);
    url.searchParams.set("mode", nextMode);
    url.searchParams.set("returnTo", returnTo);
    window.history.replaceState(null, "", `${url.pathname}${url.search}`);
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setIsSubmitting(true);
    try {
      const response = await fetch(`/api/auth/${mode}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username, password }),
      });
      const result = await response.json().catch(() => null) as { error?: string } | null;
      if (!response.ok) {
        setError(result?.error ?? (isSignup ? "Could not create your account." : "Could not sign in."));
        return;
      }
      if (isSignup) {
        window.location.assign(`/profile/setup?returnTo=${encodeURIComponent(returnTo)}`);
      } else {
        window.location.assign(returnTo);
      }
    } catch {
      setError("Could not reach the server. Try again.");
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <>
      <div className="auth-providers">
        <a className="auth-provider" href={`/api/auth/google?returnTo=${encodeURIComponent(returnTo)}`}>Continue with Google</a>
      </div>
      <p className="auth-divider"><span>or use username and password</span></p>
      <div className="auth-mode-switch" aria-label="Account access mode">
        <button type="button" aria-pressed={!isSignup} onClick={() => switchMode("login")}>Sign in</button>
        <button type="button" aria-pressed={isSignup} onClick={() => switchMode("signup")}>Create account</button>
      </div>
      <form className="auth-form" onSubmit={handleSubmit}>
        <label htmlFor="account-username">Username</label>
        <input id="account-username" name="username" type="text" required minLength={3} maxLength={24} pattern="[A-Za-z0-9_]{3,24}" autoComplete="username" value={username} onChange={(event) => setUsername(event.target.value)} />
        <label htmlFor="account-password">Password</label>
        <input id="account-password" name="password" type="password" required minLength={isSignup ? 8 : 1} autoComplete={isSignup ? "new-password" : "current-password"} value={password} onChange={(event) => setPassword(event.target.value)} />
        {error && <p className="auth-error" role="alert">{error}</p>}
        <button type="submit" disabled={isSubmitting}>{isSubmitting ? "Please wait..." : isSignup ? "Create account" : "Sign in"}<span aria-hidden="true">→</span></button>
      </form>
    </>
  );
}