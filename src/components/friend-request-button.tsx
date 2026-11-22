"use client";

import Link from "next/link";
import { useState } from "react";

export type FriendRequestStatus = "none" | "sent" | "incoming" | "friends";

export function FriendRequestButton({ username, initialStatus }: { username: string; initialStatus: FriendRequestStatus }) {
  const [status, setStatus] = useState(initialStatus);
  const [isSending, setIsSending] = useState(false);
  const [error, setError] = useState("");

  async function sendRequest() {
    setError("");
    setIsSending(true);
    try {
      const response = await fetch(`/api/users/${encodeURIComponent(username)}/friend-request`, { method: "POST" });
      const result = await response.json().catch(() => null) as { error?: string } | null;
      if (!response.ok) {
        setError(result?.error ?? "Could not send a friend request.");
        return;
      }
      setStatus("sent");
    } catch {
      setError("Could not reach the server. Try again.");
    } finally {
      setIsSending(false);
    }
  }

  if (status === "friends") return <span className="friend-request-status">Friends</span>;
  if (status === "incoming") return <Link className="friend-request-link" href="/settings">Respond to friend request</Link>;

  return <div className="friend-request-control">
    <button type="button" disabled={status === "sent" || isSending} onClick={() => void sendRequest()}>{isSending ? "Sending..." : status === "sent" ? "Request sent" : "Add friend"}</button>
    {error && <p role="alert">{error}</p>}
  </div>;
}