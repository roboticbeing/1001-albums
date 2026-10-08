"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";

export function CreateCollectionForm() {
  const router = useRouter();
  const [name, setName] = useState("");
  const [mediaType, setMediaType] = useState<"album" | "book" | "song">("album");
  const [visibility, setVisibility] = useState("public");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setSaving(true);
    const response = await fetch("/api/collections", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name, visibility, mediaType }),
    });
    const result = await response.json().catch(() => null) as { error?: string; collection?: { id: number } } | null;
    setSaving(false);
    if (!response.ok || !result?.collection) {
      setError(result?.error ?? "Could not create the collection.");
      return;
    }
    router.push(`/collections/${result.collection.id}`);
  }

  return (
    <form className="album-form" onSubmit={submit}>
      <label htmlFor="collection-name">Name</label>
      <input id="collection-name" value={name} onChange={(event) => setName(event.target.value)} minLength={2} maxLength={80} required />
      <label htmlFor="collection-media-type">Collection type</label>
      <select id="collection-media-type" value={mediaType} onChange={(event) => setMediaType(event.target.value as "album" | "book" | "song")}>
        <option value="album">Albums</option>
        <option value="book">Books</option>
        <option value="song">Songs</option>
      </select>
      <label htmlFor="collection-visibility">Visibility</label>
      <select id="collection-visibility" value={visibility} onChange={(event) => setVisibility(event.target.value)}>
        <option value="public">Public, anyone can browse</option>
        <option value="private">Private, only you can see it</option>
        <option value="group">Group, invited members can contribute</option>
      </select>
      {error && <p className="form-error" role="alert">{error}</p>}
      <button type="submit" disabled={saving}>{saving ? "Creating..." : `Create ${mediaType} collection`}<span aria-hidden="true">→</span></button>
    </form>
  );
}