"use client";

import { useState, type FormEvent } from "react";

export function InviteCollectionMemberForm({ collectionId }: { collectionId: number }) {
  const [username, setUsername] = useState("");
  const [message, setMessage] = useState("");
  const [inviteLink, setInviteLink] = useState("");
  const [inviteLinkMessage, setInviteLinkMessage] = useState("");
  const [isCreatingLink, setIsCreatingLink] = useState(false);
  const usernameInputId = `invite-username-${collectionId}`;
  const inviteLinkInputId = `invite-link-${collectionId}`;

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

  async function copyInviteLink() {
    setInviteLinkMessage("");
    setIsCreatingLink(true);
    const response = await fetch(`/api/collections/${collectionId}/invite-link`, { method: "POST" });
    const result = await response.json().catch(() => null) as { error?: string; path?: string } | null;
    setIsCreatingLink(false);
    if (!response.ok || !result?.path) {
      setInviteLinkMessage(result?.error ?? "Could not create an invite link.");
      return;
    }

    const link = new URL(result.path, window.location.origin).toString();
    setInviteLink(link);
    try {
      await navigator.clipboard.writeText(link);
      setInviteLinkMessage("Invite link copied. Anyone with it can join.");
    } catch {
      setInviteLinkMessage("Select and copy this invite link. Anyone with it can join.");
    }
  }

  return <details className="invite-member">
    <summary aria-label="Invite members" title="Invite members"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m22 2-7 20-4-9-9-4Z"/><path d="M22 2 11 13"/></svg></summary>
    <form className="invite-member-form" onSubmit={submit}>
      <label htmlFor={usernameInputId}>Invite a member</label>
      <div><input id={usernameInputId} value={username} onChange={(event) => setUsername(event.target.value)} autoComplete="off" required /><button type="submit">Invite</button></div>
      <button type="button" onClick={() => void copyInviteLink()} disabled={isCreatingLink}>{isCreatingLink ? "Creating link..." : "Copy invite link"}</button>
      {inviteLink && <input className="invite-link-value" id={inviteLinkInputId} aria-label="Invite link" value={inviteLink} readOnly onFocus={(event) => event.currentTarget.select()} />}
      <p role="status">{inviteLinkMessage || message}</p>
    </form>
  </details>;
}