"use client";

import { FormEvent, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
type AddedAlbum = {
  title: string;
  artist: string;
  coverUrl: string | null;
};

type SuggestedAlbum = AddedAlbum & { id: string; releaseYear: number | null; durationMs?: number; slug?: string | null; editionId?: string | null };
type BookEdition = { id: string; title: string; publisher: string | null; publishDate: string | null; releaseYear: number | null; coverUrl: string | null };

export default function AddAlbumPage() {
  const searchParams = useSearchParams();
  const requestedMediaType = searchParams.get("mediaType");
  const mediaType = requestedMediaType === "book" || requestedMediaType === "song" ? requestedMediaType : "album";
  const collectionId = searchParams.get("collectionId");
  const [albumName, setAlbumName] = useState("");
  const [whyAdded, setWhyAdded] = useState("");
  const [album, setAlbum] = useState<AddedAlbum | null>(null);
  const [addedCollectionHref, setAddedCollectionHref] = useState("/collection");
  const [selectedAlbum, setSelectedAlbum] = useState<SuggestedAlbum | null>(null);
  const [suggestions, setSuggestions] = useState<SuggestedAlbum[]>([]);
  const [editions, setEditions] = useState<BookEdition[]>([]);
  const [editionError, setEditionError] = useState("");
  const [isLoadingEditions, setIsLoadingEditions] = useState(false);
  const [coverFile, setCoverFile] = useState<File | null>(null);
  const [coverPreview, setCoverPreview] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const suppressNextSearch = useRef(false);

  useEffect(() => {
    if (!coverPreview) return;
    return () => URL.revokeObjectURL(coverPreview);
  }, [coverPreview]);

  useEffect(() => {
    if (suppressNextSearch.current) {
      suppressNextSearch.current = false;
      return;
    }
    if (albumName.trim().length < 2) return;
    const timer = window.setTimeout(async () => {
      const endpoint = mediaType === "book" ? "/api/books" : mediaType === "song" ? "/api/songs" : "/api/albums";
      const response = await fetch(`${endpoint}?query=${encodeURIComponent(albumName.trim())}`);
      if (!response.ok) return;
      const result = await response.json() as {
        albums?: Array<{ id: string; title: string; artist: string; coverUrl: string | null; releaseYear: number | null }>;
        books?: Array<{ id: string; title: string; author: string; coverUrl: string | null; slug: string | null; releaseYear: number | null }>;
        songs?: Array<{ id: string; title: string; artist: string; coverUrl: string | null; releaseYear: number | null; durationMs: number }>;
      };
      setSuggestions(mediaType === "book"
        ? (result.books ?? []).map((book) => ({ id: book.id, title: book.title, artist: book.author, coverUrl: book.coverUrl, slug: book.slug, releaseYear: book.releaseYear }))
        : mediaType === "song"
          ? (result.songs ?? []).map((song) => ({ ...song }))
          : (result.albums ?? []));
    }, 250);
    return () => window.clearTimeout(timer);
  }, [albumName, mediaType]);

  useEffect(() => {
    ["--palette-1", "--palette-2", "--palette-3"].forEach((property) => document.documentElement.style.removeProperty(property));
  }, []);

  async function findEditionCovers() {
    if (!selectedAlbum) return;
    setIsLoadingEditions(true);
    setEditionError("");
    setEditions([]);
    try {
      const response = await fetch(`/api/books/editions?bookId=${encodeURIComponent(selectedAlbum.id)}`);
      const result = await response.json() as { editions?: BookEdition[]; error?: string };
      if (!response.ok) {
        setEditionError(result.error ?? "Could not find editions.");
        return;
      }
      const editionsWithCovers = (result.editions ?? []).filter((edition) => edition.coverUrl);
      setEditions(editionsWithCovers);
      if (!editionsWithCovers.length) setEditionError("No edition covers found. You can upload one instead.");
    } catch {
      setEditionError("Could not find editions.");
    } finally {
      setIsLoadingEditions(false);
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setAlbum(null);
    setIsSaving(true);
    try {
      setAddedCollectionHref(collectionId && /^\d+$/.test(collectionId) ? `/collections/${collectionId}` : "/collection");
      let response: Response;
      if (mediaType === "book") {
        const formData = new FormData();
        formData.set("selectedBook", JSON.stringify({
          id: selectedAlbum?.id,
          title: selectedAlbum?.title,
          author: selectedAlbum?.artist,
          slug: selectedAlbum?.slug,
          editionId: selectedAlbum?.editionId,
          releaseYear: selectedAlbum?.releaseYear,
        }));
        formData.set("whyAdded", whyAdded);
        if (collectionId) formData.set("collectionId", collectionId);
        if (coverFile) formData.set("cover", coverFile);
        response = await fetch("/api/books", { method: "POST", body: formData });
      } else if (mediaType === "song") {
        response = await fetch("/api/songs", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            selectedSong: selectedAlbum && { id: selectedAlbum.id, title: selectedAlbum.title, artist: selectedAlbum.artist, coverUrl: selectedAlbum.coverUrl, releaseYear: selectedAlbum.releaseYear, durationMs: selectedAlbum.durationMs },
            whyAdded,
            ...(collectionId ? { collectionId: Number(collectionId) } : {}),
          }),
        });
      } else {
        response = await fetch("/api/albums", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ albumName, whyAdded, selectedAlbum, ...(collectionId ? { collectionId: Number(collectionId) } : {}) }),
        });
      }
      const result = await response.json();
      if (!response.ok) throw new Error(result.error ?? `Could not add that ${mediaType}.`);
      setAlbum(mediaType === "book" ? { title: result.book.title, artist: result.book.author, coverUrl: result.book.coverUrl } : mediaType === "song" ? { title: result.song.title, artist: result.song.artist, coverUrl: result.song.coverUrl } : result.album);
      setAlbumName("");
      setWhyAdded("");
      setSelectedAlbum(null);
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : `Could not add that ${mediaType}.`);
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <main className="simple-page add-page">
        <header className="simple-header"><Link href="/">Home</Link><span>Add {mediaType}</span></header>
        <h1>Add {mediaType === "book" ? "a book" : mediaType === "song" ? "a song" : "an album"}</h1>
        <p className="simple-copy">{mediaType === "book" ? "Search for a book. Your pick will join the collection’s reading rotation." : mediaType === "song" ? "Search Spotify for a song. Your pick will join the collection’s listening rotation." : "Search Spotify for an album. Your pick will be added to the collection and become part of the daily rotation."}</p>
        <form className="album-form" onSubmit={handleSubmit}>
          <label htmlFor="album-name">{mediaType === "book" ? "Book title" : mediaType === "song" ? "Song title" : "Album name"}</label>
          <div className="album-search-row">
            <div className="album-search-field">
              <input id="album-name" type="text" required value={albumName} onChange={(event) => { const value = event.target.value; setAlbumName(value); setSuggestions([]); if (selectedAlbum && value !== selectedAlbum.title) { setSelectedAlbum(null); setEditions([]); setCoverFile(null); setCoverPreview(null); } }} placeholder={mediaType === "book" ? "Search Hardcover by title or author" : mediaType === "song" ? "Search Spotify by song or artist" : "Search Spotify by album name"} autoComplete="off" />
              {suggestions.length > 0 && <div className="album-suggestions" role="listbox">
                {suggestions.map((suggestion) => <button key={suggestion.id} type="button" onClick={() => { suppressNextSearch.current = true; setSelectedAlbum(suggestion); setAlbumName(suggestion.title); setSuggestions([]); setEditions([]); setEditionError(""); setCoverFile(null); setCoverPreview(null); }} aria-selected={selectedAlbum?.id === suggestion.id} role="option">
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
          {mediaType === "book" && selectedAlbum && <div className="book-cover-options">
            <button type="button" className="collection-action" onClick={() => void findEditionCovers()} disabled={isLoadingEditions}>{isLoadingEditions ? "Finding editions..." : selectedAlbum.coverUrl ? "Choose another edition cover" : "Find edition cover"}</button>
            <label className="book-cover-upload">{coverFile ? "Replace uploaded cover" : "Upload your own cover"}
              <input type="file" accept="image/jpeg,image/png,image/webp" onChange={(event) => {
                const file = event.currentTarget.files?.[0] ?? null;
                setCoverFile(file);
                setCoverPreview(file ? URL.createObjectURL(file) : null);
                setEditions([]);
                event.currentTarget.value = "";
              }} />
            </label>
            {editionError && <p className="form-error" role="status">{editionError}</p>}
            {editions.length > 0 && <div className="book-edition-results" aria-label="Edition covers">
              {editions.map((edition) => <button key={edition.id} type="button" onClick={() => {
                setSelectedAlbum((current) => current ? { ...current, editionId: edition.id, coverUrl: edition.coverUrl } : current);
                setCoverFile(null);
                setCoverPreview(null);
                setEditions([]);
              }}>
                {edition.coverUrl && <span className="book-edition-cover" style={{ backgroundImage: `url(${edition.coverUrl})` }} />}
                <span>{edition.publishDate ?? edition.title}{edition.publisher ? ` · ${edition.publisher}` : ""}</span>
              </button>)}
            </div>}
          </div>}
          <label htmlFor="why-added">Why are you adding it? <span>(optional)</span></label>
          <textarea id="why-added" value={whyAdded} onChange={(event) => setWhyAdded(event.target.value)} placeholder="A sentence for the collection" rows={3} />
          <button type="submit" disabled={isSaving || (mediaType !== "album" && !selectedAlbum)}>{isSaving ? "Adding..." : `Add ${mediaType}`}<span aria-hidden="true">→</span></button>
        </form>
        {error && <p className="form-error" role="alert">{error}</p>}
        <nav className="stage-links simple-footer" aria-label={`Add ${mediaType} navigation`}>
          <Link href="/">Home <span aria-hidden="true">↗</span></Link>
          <Link href={collectionId && /^\d+$/.test(collectionId) ? `/collections/${collectionId}` : "/collection"}>Collection <span aria-hidden="true">↗</span></Link>
          <Link href="/login">Account</Link>
        </nav>
    </main>
  );
}
