"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

export function JoinCollectionButton({ collectionId }: { collectionId: number }) {
  const router = useRouter();
  const [isJoining, setIsJoining] = useState(false);
  const [error, setError] = useState("");

  async function joinCollection() {
    setIsJoining(true);
    setError("");
    try {
      const response = await fetch(`/api/collections/${collectionId}/join`, { method: "POST" });
      const result = await response.json().catch(() => null) as { error?: string } | null;
      if (!response.ok) {
        setError(result?.error ?? "Could not join this collection.");
        return;
      }
      router.refresh();
    } catch {
      setError("Could not reach the server. Try again.");
    } finally {
      setIsJoining(false);
    }
  }

  return <span className="join-collection-control">
    <button className="collection-join-button" type="button" disabled={isJoining} onClick={() => void joinCollection()}>{isJoining ? "Joining..." : "Join collection"}</button>
    {error && <span className="join-collection-error" role="alert">{error}</span>}
  </span>;
}