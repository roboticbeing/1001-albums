"use client";

import { useRouter } from "next/navigation";
import { useRef, useState, type FormEvent } from "react";

export function CollectionManagement({ collectionId, initialName, initialVisibility, initialJoinRule }: { collectionId: number; initialName: string; initialVisibility: string; initialJoinRule: "none" | "anyone" | "friends" | "invite_only" }) {
  const router = useRouter();
  const detailsRef = useRef<HTMLDetailsElement>(null);
  const [name, setName] = useState(initialName);
  const [visibility, setVisibility] = useState(initialVisibility);
  const [joinRule, setJoinRule] = useState(initialJoinRule);
  const [error, setError] = useState("");
  const [isSaving, setIsSaving] = useState(false);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setIsSaving(true);
    const response = await fetch(`/api/collections/${collectionId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name, visibility, joinRule }),
    });
    const result = await response.json().catch(() => null) as { error?: string } | null;
    setIsSaving(false);
    if (!response.ok) {
      setError(result?.error ?? "Could not update the collection.");
      return;
    }
    if (detailsRef.current) detailsRef.current.open = false;
    router.refresh();
  }

  async function remove() {
    if (!window.confirm(`Delete “${initialName}” and all its items? This cannot be undone.`)) return;
    setError("");
    setIsSaving(true);
    const response = await fetch(`/api/collections/${collectionId}`, { method: "DELETE" });
    const result = await response.json().catch(() => null) as { error?: string } | null;
    setIsSaving(false);
    if (!response.ok) {
      setError(result?.error ?? "Could not delete the collection.");
      if (detailsRef.current) detailsRef.current.open = true;
      return;
    }
    router.refresh();
  }

  function cancelEditing() {
    setName(initialName);
    setVisibility(initialVisibility);
    setJoinRule(initialJoinRule);
    setError("");
    if (detailsRef.current) detailsRef.current.open = false;
  }

  return <div className="collection-management-controls">
    <details className="collection-management" ref={detailsRef}>
      <summary aria-label="Edit collection" title="Edit collection">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m16 4 4 4M4 20l4-.8L19 8a2.1 2.1 0 0 0-3-3L5 16l-1 4Z" /></svg>
      </summary>
      <div className="collection-management-panel">
        <form className="collection-management-form" onSubmit={save}>
          <label htmlFor={`collection-name-${collectionId}`}>Name</label>
          <input id={`collection-name-${collectionId}`} value={name} onChange={(event) => setName(event.target.value)} minLength={2} maxLength={80} required />
          <label htmlFor={`collection-visibility-${collectionId}`}>Visibility</label>
          <select id={`collection-visibility-${collectionId}`} value={visibility} onChange={(event) => setVisibility(event.target.value)}>
            <option value="public">Public</option>
            <option value="private">Private</option>
          </select>
          <label htmlFor={`collection-join-policy-${collectionId}`}>Who can join?</label>
          <select id={`collection-join-policy-${collectionId}`} value={joinRule} onChange={(event) => setJoinRule(event.target.value as "none" | "anyone" | "friends" | "invite_only")}>
            <option value="none">No one</option>
            <option value="anyone">Anyone</option>
            <option value="friends">Friends only</option>
            <option value="invite_only">Invite only</option>
          </select>
          {error && <p role="alert">{error}</p>}
          <div className="collection-management-actions">
            <button type="button" onClick={cancelEditing}>Cancel</button>
            <button type="submit" disabled={isSaving}>{isSaving ? "Saving..." : "Save"}</button>
          </div>
        </form>
      </div>
    </details>
    <button className="collection-delete-icon" type="button" aria-label="Delete collection" title="Delete collection" disabled={isSaving} onClick={() => void remove()}>
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18" /></svg>
    </button>
  </div>;
}