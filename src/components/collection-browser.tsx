"use client";

import { useEffect, useRef, useState } from "react";
import { CoverPalette } from "@/components/cover-palette";

export type CollectionReview = { author: string; body: string; comments: Array<{ author: string; body: string }> };

export type CollectionAlbum = {
  id: number | null;
  title: string;
  artist: string;
  releaseYear: number | null;
  coverUrl: string;
  spotifyUrl: string;
  addedBy: string;
  canDelete: boolean;
  whyAdded: string;
  averageRating: number | null;
  reviews: CollectionReview[];
};

function startsAWord(value: string, query: string) {
  const queryWords = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const valueWords = value.toLowerCase().split(/\s+/);
  return queryWords.length > 0 && queryWords.every((queryWord) => valueWords.some((valueWord) => valueWord.startsWith(queryWord)));
}

function shortenNote(value: string) {
  const limit = 100;
  return value.length > limit ? `${value.slice(0, limit).trimEnd()}...` : value;
}

export function CollectionBrowser({ albums, archive }: { albums: CollectionAlbum[]; archive: CollectionAlbum[] }) {
  const [mode, setMode] = useState<"unchosen" | "archive">("unchosen");
  const [collection, setCollection] = useState(albums);
  const [index, setIndex] = useState(0);
  const [spotlightAuthor, setSpotlightAuthor] = useState<string | null>(null);
  const [spotlightArtist, setSpotlightArtist] = useState<string | null>(null);
  const [userQuery, setUserQuery] = useState("");
  const [userSearchOpen, setUserSearchOpen] = useState(false);
  const [noteExpanded, setNoteExpanded] = useState(false);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const noteWrapRef = useRef<HTMLDivElement>(null);
  const activeCollection = mode === "archive" ? archive : collection;
  const album = activeCollection[index] ?? activeCollection[0];
  const albumsByAuthor = spotlightAuthor ? [...collection, ...archive].filter((item) => item.addedBy === spotlightAuthor) : [];
  const albumsByArtist = spotlightArtist ? [...collection, ...archive].filter((item) => item.artist === spotlightArtist) : [];
  const allAlbums = [...collection, ...archive];
  const existingUsers = [...new Set(allAlbums.map((item) => item.addedBy))].sort((first, second) => first.localeCompare(second));
  const normalizedQuery = userQuery.trim().toLowerCase();
  const matchingUsers = existingUsers.filter((user) => startsAWord(user, normalizedQuery));
  const matchingAlbums = allAlbums.filter((item, albumIndex, albums) => albums.findIndex((candidate) => candidate.id === item.id) === albumIndex && startsAWord(item.title, normalizedQuery));
  const matchingArtists = [...new Set(allAlbums.map((item) => item.artist))].filter((artist) => startsAWord(artist, normalizedQuery)).sort((first, second) => first.localeCompare(second));

  useEffect(() => {
    if (userSearchOpen) searchInputRef.current?.focus();
  }, [userSearchOpen]);

  useEffect(() => {
    if (!noteExpanded) return;
    function handleOutsideClick(event: PointerEvent) {
      if (!noteWrapRef.current?.contains(event.target as Node)) setNoteExpanded(false);
    }
    document.addEventListener("pointerdown", handleOutsideClick);
    return () => document.removeEventListener("pointerdown", handleOutsideClick);
  }, [noteExpanded]);

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      const target = event.target as HTMLElement | null;
      if (target?.matches("input, textarea, select, button")) return;
      if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
      event.preventDefault();
      const direction = event.key === "ArrowLeft" ? -1 : 1;
      setUserQuery("");
      setUserSearchOpen(false);
      setNoteExpanded(false);
      setIndex((current) => Math.max(0, Math.min(activeCollection.length - 1, current + direction)));
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [activeCollection.length]);

  function selectMode(nextMode: "unchosen" | "archive") {
    setMode(nextMode);
    setIndex(0);
    setUserQuery("");
    setUserSearchOpen(false);
    setNoteExpanded(false);
  }

  function move(step: number) {
    setUserQuery("");
    setUserSearchOpen(false);
    setNoteExpanded(false);
    setIndex((current) => Math.max(0, Math.min(activeCollection.length - 1, current + step)));
  }

  async function deleteAlbum() {
    if (!album?.id || !window.confirm(`Delete ${album.title} from the collection?`)) return;
    const response = await fetch(`/api/albums/${album.id}`, { method: "DELETE" });
    if (!response.ok) return;
    const remaining = collection.filter((item) => item.id !== album.id);
    setCollection(remaining);
    setIndex((current) => Math.min(current, Math.max(remaining.length - 1, 0)));
  }

  function jumpToAlbum(target: CollectionAlbum) {
    const archiveIndex = archive.findIndex((item) => item.id === target.id);
    if (archiveIndex !== -1) {
      setMode("archive");
      setIndex(archiveIndex);
    } else {
      const listenIndex = collection.findIndex((item) => item.id === target.id);
      if (listenIndex !== -1) {
        setMode("unchosen");
        setIndex(listenIndex);
      }
    }
    setSpotlightAuthor(null);
    setSpotlightArtist(null);
    setNoteExpanded(false);
  }

  function selectUser(user: string) {
    setSpotlightAuthor(user);
    setSpotlightArtist(null);
    setUserQuery("");
    setUserSearchOpen(false);
  }

  function selectArtist(artist: string) {
    setSpotlightArtist(artist);
    setSpotlightAuthor(null);
    setUserQuery("");
    setUserSearchOpen(false);
  }

  if (!album) return null;

  return (
    <CoverPalette imageUrl={album.coverUrl}>
      <main className="collection-page">
        <header className="collection-header">
          <a href="/">Home</a><span>The collection</span>
        </header>
        <nav className="collection-modes" aria-label="Collection views">
          <button className={mode === "unchosen" ? "selected" : ""} type="button" onClick={() => selectMode("unchosen")}>To Listen</button>
          <button className={mode === "archive" ? "selected" : ""} type="button" onClick={() => selectMode("archive")}>Archive</button>
          <div className={`collection-user-search${userSearchOpen ? " open" : ""}`}>
            <button className="collection-search-toggle" type="button" onClick={() => setUserSearchOpen((open) => !open)} aria-label={userSearchOpen ? "Close user search" : "Search users"} title={userSearchOpen ? "Close user search" : "Search users"}><svg className="search-glyph" viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7" /><path d="m16.5 16.5 4 4" /></svg></button>
            {userSearchOpen && <>
              <div className="collection-search-dropdown">
                <div className="collection-search-input-wrap">
                  <input ref={searchInputRef} id="collection-user-search" type="text" value={userQuery} onChange={(event) => setUserQuery(event.target.value)} autoComplete="off" />
                  {userQuery && <button className="collection-search-clear" type="button" onClick={() => setUserQuery("")} aria-label="Clear search"><span className="search-clear-glyph" aria-hidden="true" /></button>}
                </div>
                {userQuery.trim() && <div className="collection-user-results" role="listbox" aria-label="Search results">
                  {matchingUsers.length > 0 && <><span className="collection-search-heading collection-search-users">Users</span>{matchingUsers.map((user) => <button className="collection-search-users" key={`user-${user}`} type="button" role="option" onClick={() => selectUser(user)}>{user}</button>)}</>}
                  {matchingArtists.length > 0 && <><span className="collection-search-heading collection-search-artists">Artists</span>{matchingArtists.map((artist) => <button className="collection-search-artists" key={`artist-${artist}`} type="button" role="option" onClick={() => selectArtist(artist)}>{artist}</button>)}</>}
                  {matchingAlbums.length > 0 && <><span className="collection-search-heading collection-search-albums">Albums</span>{matchingAlbums.map((item) => <button className="collection-search-albums" key={`album-${item.id ?? item.title}`} type="button" role="option" onClick={() => { setUserQuery(""); setUserSearchOpen(false); jumpToAlbum(item); }}>{item.title}</button>)}</>}
                  {!matchingUsers.length && !matchingArtists.length && !matchingAlbums.length && <span>No matches</span>}
                </div>}
              </div>
            </>}
          </div>
        </nav>
        <section className="collection-browser" aria-live="polite">
          <button className="collection-cover-link" type="button" onClick={() => window.open(album.spotifyUrl, "_blank", "noopener,noreferrer")} aria-label={`Open ${album.title} on Spotify`}>
            <span className="collection-cover" role="img" aria-label={`${album.title} cover`} style={{ backgroundImage: `url(${album.coverUrl})` }} />
          </button>
          <div className="collection-details">
            <h2 className={album.title.length > 28 ? "long-title" : undefined}>{album.title}</h2>
            <p className="collection-meta">{album.artist}{album.releaseYear ? `, ${album.releaseYear}` : ""}</p>
            <p className="collection-added">Added by <button type="button" className="collection-added-name" onClick={() => selectUser(album.addedBy)}>{album.addedBy}</button></p>
            <div className="collection-why-wrap" ref={noteWrapRef}><p className={`collection-why${noteExpanded ? " expanded" : ""}`}><span className="collection-note-scroll">{album.whyAdded ? `“${noteExpanded ? album.whyAdded : shortenNote(album.whyAdded)}”` : " "}{album.whyAdded.length > 100 && <button className="collection-note-toggle" type="button" onClick={() => setNoteExpanded((expanded) => !expanded)}>{noteExpanded ? "Show less" : "Read more"}</button>}</span></p>{noteExpanded && <button className="collection-note-close" type="button" onClick={() => setNoteExpanded(false)} aria-label="Close note"><span className="search-clear-glyph" aria-hidden="true" /></button>}</div>
            {mode === "archive" && <div className="archive-summary"><strong>{album.averageRating ? `${album.averageRating.toFixed(1)} / 5 average` : "No ratings yet"}</strong><span>{album.reviews.length} review{album.reviews.length === 1 ? "" : "s"}</span></div>}
            <div className="collection-controls">
              <button type="button" onClick={() => move(-1)} disabled={index === 0} aria-label="Previous album">←</button><span>Flip through the collection</span><button type="button" onClick={() => move(1)} disabled={index === activeCollection.length - 1} aria-label="Next album">→</button>
            </div>
            <p className="collection-count">{String(index + 1).padStart(2, "0")} / {String(activeCollection.length).padStart(2, "0")}</p>
            {album.canDelete && <button className="collection-delete" type="button" onClick={deleteAlbum}>Delete album</button>}
            {mode === "archive" && <div className="archive-reviews">{album.reviews.map((review, reviewIndex) => <article key={`${review.author}-${reviewIndex}`}><strong>{review.author}</strong><p>{review.body}</p>{review.comments.map((comment, commentIndex) => <small key={`${comment.author}-${commentIndex}`}>{comment.author}: {comment.body}</small>)}</article>)}</div>}
          </div>
        </section>
        <nav className="stage-links" aria-label="Collection navigation"><a href="/">Home <span aria-hidden="true">↗</span></a><a href="/add">Add album <span aria-hidden="true">+</span></a></nav>
        {(spotlightAuthor || spotlightArtist) && <div className="spotlight-overlay" role="dialog" aria-label={spotlightAuthor ? `Albums added by ${spotlightAuthor}` : `Albums by ${spotlightArtist}`}>
          <div className="spotlight-panel">
            <header><strong>{spotlightAuthor ?? spotlightArtist}</strong>{spotlightAuthor ? " added " : " has "}{spotlightAuthor ? albumsByAuthor.length : albumsByArtist.length} album{(spotlightAuthor ? albumsByAuthor.length : albumsByArtist.length) === 1 ? "" : "s"}<button type="button" className="spotlight-close" onClick={() => { setSpotlightAuthor(null); setSpotlightArtist(null); }} aria-label="Close">×</button></header>
            <ul>
              {(spotlightAuthor ? albumsByAuthor : albumsByArtist).map((item) => <li key={item.id ?? item.title}><button type="button" onClick={() => jumpToAlbum(item)}><span className="spotlight-cover" style={{ backgroundImage: `url(${item.coverUrl})` }} /><span><span>{item.title}</span><small>{item.artist}</small></span></button></li>)}
            </ul>
          </div>
        </div>}
      </main>
    </CoverPalette>
  );
}
