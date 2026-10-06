"use client";

import { useState, type FormEvent } from "react";

export function InviteCollectionMemberForm({ collectionId }: { collectionId: number }) {
  const [username, setUsername] = useState("");
  const [message, setMessage] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage("");
    const response = await fetch(`/api/collections/${collectionId}/members`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username }),
    });
    const result = await response.json().catch(() => null) as { error?: string } | null;
    setMessage(response.ok ? `${username} can now contribute.` : result?.error ?? "Could not invite that member.");
    if (response.ok) setUsername("");
  }

  return <form className="invite-member-form" onSubmit={submit}>
    <label htmlFor="invite-username">Invite a member</label>
    <div><input id="invite-username" value={username} onChange={(event) => setUsername(event.target.value)} autoComplete="off" required /><button type="submit">Invite</button></div>
    <p role="status">{message}</p>
  </form>;
}