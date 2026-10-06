"use client";

import { FormEvent, useEffect, useRef, useState } from "react";
import Link from "next/link";
type AddedAlbum = {
  title: string;
  artist: string;
  coverUrl: string | null;
};

type SuggestedAlbum = AddedAlbum & { id: string; spotifyUrl: string; releaseYear: number | null };

export default function AddAlbumPage() {
  const [albumName, setAlbumName] = useState("");
  const [whyAdded, setWhyAdded] = useState("");
  const [album, setAlbum] = useState<AddedAlbum | null>(null);
  const [addedCollectionHref, setAddedCollectionHref] = useState("/collection");
  const [selectedAlbum, setSelectedAlbum] = useState<SuggestedAlbum | null>(null);
  const [suggestions, setSuggestions] = useState<SuggestedAlbum[]>([]);
  const [error, setError] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const suppressNextSearch = useRef(false);

  useEffect(() => {
    if (suppressNextSearch.current) {
      suppressNextSearch.current = false;
      return;
    }
    if (albumName.trim().length < 2) return;
    const timer = window.setTimeout(async () => {
      const response = await fetch(`/api/albums?query=${encodeURIComponent(albumName.trim())}`);
      if (!response.ok) return;
      const result = await response.json();
      setSuggestions(result.albums ?? []);
    }, 250);
    return () => window.clearTimeout(timer);
  }, [albumName]);

  useEffect(() => {
    ["--palette-1", "--palette-2", "--palette-3"].forEach((property) => document.documentElement.style.removeProperty(property));
  }, []);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setAlbum(null);
    setIsSaving(true);
    try {
      const collectionId = new URLSearchParams(window.location.search).get("collectionId");
      setAddedCollectionHref(collectionId && /^\d+$/.test(collectionId) ? `/collections/${collectionId}` : "/collection");
      const response = await fetch("/api/albums", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ albumName, whyAdded, selectedAlbum, ...(collectionId ? { collectionId: Number(collectionId) } : {}) }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error ?? "Could not add that album.");
      setAlbum(result.album);
      setAlbumName("");
      setWhyAdded("");
      setSelectedAlbum(null);
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : "Could not add that album.");
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <main className="simple-page add-page">
        <header className="simple-header"><Link href="/">Home</Link><span>Add album</span></header>
        <h1>Add an album</h1>
        <p className="simple-copy">Search Spotify for an album. Your pick will be added to the collection and become part of the daily rotation.</p>
        <form className="album-form" onSubmit={handleSubmit}>
          <label htmlFor="album-name">Album name</label>
          <div className="album-search-row">
            <div className="album-search-field">
              <input id="album-name" type="text" required value={albumName} onChange={(event) => { const value = event.target.value; setAlbumName(value); setSuggestions([]); if (selectedAlbum && value !== selectedAlbum.title) setSelectedAlbum(null); }} placeholder="Search Spotify by album name" autoComplete="off" />
              {suggestions.length > 0 && <div className="album-suggestions" role="listbox">
                {suggestions.map((suggestion) => <button key={suggestion.id} type="button" onClick={() => { suppressNextSearch.current = true; setSelectedAlbum(suggestion); setAlbumName(suggestion.title); setSuggestions([]); }} aria-selected={selectedAlbum?.id === suggestion.id} role="option">
                  {suggestion.coverUrl && <span className="suggestion-cover" style={{ backgroundImage: `url(${suggestion.coverUrl})` }} />}
                  <span><strong>{suggestion.title}</strong><small>{suggestion.artist}</small></span>
                </button>)}
              </div>}
            </div>
            {selectedAlbum ? <div className="selected-album" aria-live="polite">
              {selectedAlbum.coverUrl && <span className="selected-album-cover" role="img" aria-label={`${selectedAlbum.title} cover`} style={{ backgroundImage: `url(${selectedAlbum.coverUrl})` }} />}
              <span><strong>{selectedAlbum.title}</strong><small>{selectedAlbum.artist}</small></span>
            </div> : album && <div className="added-toast" role="status">
              {album.coverUrl && <span className="added-toast-cover" role="img" aria-label={`${album.title} cover`} style={{ backgroundImage: `url(${album.coverUrl})` }} />}
              <p><strong>{album.title}</strong> by {album.artist} was added.</p>
              <Link href={addedCollectionHref}>See it in the <span className="added-toast-collection-link">collection <span aria-hidden="true">↗</span></span></Link>
              <button type="button" className="added-toast-close" onClick={() => setAlbum(null)} aria-label="Dismiss"><span className="search-clear-glyph" aria-hidden="true" /></button>
            </div>}
          </div>
          <label htmlFor="why-added">Why are you adding it? <span>(optional)</span></label>
          <textarea id="why-added" value={whyAdded} onChange={(event) => setWhyAdded(event.target.value)} placeholder="A sentence for the collection" rows={3} />
          <button type="submit" disabled={isSaving}>{isSaving ? "Adding..." : "Add album"}<span aria-hidden="true">→</span></button>
        </form>
        {error && <p className="form-error" role="alert">{error}</p>}
        <nav className="stage-links simple-footer" aria-label="Add album navigation">
          <Link href="/">Home <span aria-hidden="true">↗</span></Link>
          <Link href="/collection">Collection <span aria-hidden="true">↗</span></Link>
          <Link href="/login">Account</Link>
        </nav>
    </main>
  );
}
