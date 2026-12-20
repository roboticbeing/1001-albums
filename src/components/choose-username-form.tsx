"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";

export function ChooseUsernameForm(
  { suggestedUsername, suggestedDisplayName = suggestedUsername, returnTo = "/collection" }:
  { suggestedUsername: string; suggestedDisplayName?: string; returnTo?: string }
) {
  const router = useRouter();
  const [username, setUsername] = useState(suggestedUsername);
  const [displayName, setDisplayName] = useState(suggestedDisplayName);
  const [error, setError] = useState("");
  const [isSaving, setIsSaving] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setIsSaving(true);
    const response = await fetch("/api/account/username", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username, displayName }),
    });
    const result = await response.json().catch(() => null) as { error?: string } | null;
    setIsSaving(false);
    if (!response.ok) {
      setError(result?.error ?? "Could not save that username.");
      return;
    }
    router.replace(returnTo);
    router.refresh();
  }

  return <form className="auth-form" onSubmit={submit}>
    <label htmlFor="chosen-username">Username</label>
    <input id="chosen-username" name="username" autoComplete="username" minLength={3} maxLength={24} pattern="[A-Za-z0-9_]{3,24}" required value={username} onChange={(event) => setUsername(event.target.value)} />
    <label htmlFor="display-name">Display Name</label>
    <input id="display-name" name="displayName" autoComplete="name" minLength={1} maxLength={50} required value={displayName} onChange={(event) => setDisplayName(event.target.value)} />
    {error && <p className="auth-error" role="alert">{error}</p>}
    <button type="submit" disabled={isSaving}>{isSaving ? "Saving..." : "Continue"}<span aria-hidden="true">→</span></button>
  </form>;
}