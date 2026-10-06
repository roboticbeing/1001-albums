"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";

export function CollectionManagement({ collectionId, initialName, initialVisibility }: { collectionId: number; initialName: string; initialVisibility: string }) {
  const router = useRouter();
  const [isEditing, setIsEditing] = useState(false);
  const [name, setName] = useState(initialName);
  const [visibility, setVisibility] = useState(initialVisibility);
  const [error, setError] = useState("");
  const [isSaving, setIsSaving] = useState(false);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setIsSaving(true);
    const response = await fetch(`/api/collections/${collectionId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name, visibility }),
    });
    const result = await response.json().catch(() => null) as { error?: string } | null;
    setIsSaving(false);
    if (!response.ok) {
      setError(result?.error ?? "Could not update the collection.");
      return;
    }
    setIsEditing(false);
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
      return;
    }
    router.refresh();
  }

  return <details className="collection-management">
    <summary>Manage</summary>
    <div className="collection-management-panel">
      <div className="collection-management-actions">
        <button type="button" onClick={() => { setIsEditing((editing) => !editing); setError(""); }}>{isEditing ? "Cancel edit" : "Edit"}</button>
        <button type="button" className="collection-management-delete" disabled={isSaving} onClick={() => void remove()}>Delete</button>
      </div>
      {isEditing && <form className="collection-management-form" onSubmit={save}>
        <label htmlFor={`collection-name-${collectionId}`}>Name</label>
        <input id={`collection-name-${collectionId}`} value={name} onChange={(event) => setName(event.target.value)} minLength={2} maxLength={80} required />
        <label htmlFor={`collection-visibility-${collectionId}`}>Visibility</label>
        <select id={`collection-visibility-${collectionId}`} value={visibility} onChange={(event) => setVisibility(event.target.value)}>
          <option value="public">Public</option>
          <option value="private">Private</option>
          <option value="group">Group</option>
        </select>
        {error && <p role="alert">{error}</p>}
        <button type="submit" disabled={isSaving}>{isSaving ? "Saving..." : "Save changes"}</button>
      </form>}
      {!isEditing && error && <p role="alert">{error}</p>}
    </div>
  </details>;
}