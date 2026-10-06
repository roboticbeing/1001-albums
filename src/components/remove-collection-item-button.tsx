"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

export function RemoveCollectionItemButton({ collectionId, itemId, title }: { collectionId: number; itemId: number; title: string }) {
  const router = useRouter();
  const [error, setError] = useState("");

  async function removeItem() {
    if (!window.confirm(`Remove ${title} from this collection?`)) return;
    const response = await fetch(`/api/collections/${collectionId}/items/${itemId}`, { method: "DELETE" });
    if (!response.ok) {
      const result = await response.json().catch(() => null) as { error?: string } | null;
      setError(result?.error ?? "Could not remove the album.");
      return;
    }
    router.refresh();
  }

  return <span className="remove-collection-item"><button type="button" onClick={removeItem}>Remove</button>{error && <small role="alert">{error}</small>}</span>;
}