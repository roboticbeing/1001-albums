"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { CoverPalette } from "@/components/cover-palette";
import { CollectionManagement } from "@/components/collection-management";
import { ExpandableDescription } from "@/components/expandable-description";
import { InlineReview } from "@/components/inline-review";
import { InviteCollectionMemberForm } from "@/components/invite-collection-member-form";
import { JoinCollectionButton } from "@/components/join-collection-button";
import { formatAlbumDuration } from "@/lib/duration";

export type CollectionReview = { author: string; body: string; score: number | null; comments: Array<{ author: string; body: string }> };

export type CollectionAlbum = {
  id: number | null;
  title: string;
  artist: string;
  releaseYear: number | null;
  coverUrl: string | null;
  externalUrl: string | null;
  addedBy: string;
  canDelete: boolean;
  canEditDescription: boolean;
  whyAdded: string;
  averageRating: number | null;
  reviews: CollectionReview[];
  durationMs: number | null;
  listenedOn: string | null;
};

function startsAWord(value: string, query: string) {
  const queryWords = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const valueWords = value.toLowerCase().split(/\s+/);
  return queryWords.length > 0 && queryWords.every((queryWord) => valueWords.some((valueWord) => valueWord.startsWith(queryWord)));
}

function RatingStars({ rating, label }: { rating: number; label: string }) {
  const roundedRating = Math.max(0, Math.min(5, Math.round(rating * 2) / 2));
  return <span className="archive-rating-stars" role="img" aria-label={label}>{Array.from({ length: 5 }, (_, index) => {
    const value = roundedRating - index;
    const fill = value >= 1 ? "full" : value >= 0.5 ? "half" : "empty";
    return <span key={index} className={`archive-rating-star ${fill}`} aria-hidden="true">★</span>;
  })}</span>;
}

export function CollectionBrowser({ albums, archive, selectedArchiveDay, collectionId, collectionName, mediaType, visibility, joinRule, canJoin, canAddItems, canReview, isOwner, profileUsername }: { albums: CollectionAlbum[]; archive: CollectionAlbum[]; selectedArchiveDay?: string; collectionId: number; collectionName: string; mediaType: string; visibility: string; joinRule: "none" | "anyone" | "friends" | "invite_only"; canJoin: boolean; canAddItems: boolean; canReview: boolean; isOwner: boolean; profileUsername?: string }) {
  const requestedArchiveIndex = selectedArchiveDay ? archive.findIndex((item) => item.listenedOn === selectedArchiveDay) : -1;
  const [mode, setMode] = useState<"unchosen" | "archive">(selectedArchiveDay || (!albums.length && archive.length) ? "archive" : "unchosen");
  const [collection, setCollection] = useState(albums);
  const [archivedCollection, setArchivedCollection] = useState(archive);
  const [index, setIndex] = useState(Math.max(0, requestedArchiveIndex));
  const [spotlightAuthor, setSpotlightAuthor] = useState<string | null>(null);
  const [spotlightArtist, setSpotlightArtist] = useState<string | null>(null);
  const [userQuery, setUserQuery] = useState("");
  const [userSearchOpen, setUserSearchOpen] = useState(false);
  const [editingDescription, setEditingDescription] = useState(false);
  const [descriptionDraft, setDescriptionDraft] = useState("");
  const [descriptionMessage, setDescriptionMessage] = useState("");
  const [savingDescription, setSavingDescription] = useState(false);
  const [expandedReviewsFor, setExpandedReviewsFor] = useState<number | null>(null);
  const [deletingAlbum, setDeletingAlbum] = useState(false);
  const [deleteMessage, setDeleteMessage] = useState("");
  const searchInputRef = useRef<HTMLInputElement>(null);
  const summaryRef = useRef<HTMLDivElement>(null);
  const activeCollection = mode === "archive" ? archivedCollection : collection;
  const album = activeCollection[index] ?? activeCollection[0];
  const itemLabel = mediaType === "book" ? "book" : mediaType === "song" ? "song" : "album";
  const itemLabelPlural = `${itemLabel}s`;
  const addItemHref = `/add?collectionId=${collectionId}&mediaType=${mediaType}`;
  const addItemButton = canAddItems && <Link className="collection-add-toggle" href={addItemHref} aria-label={`Add ${itemLabel}`} title={`Add ${itemLabel}`}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14" /></svg></Link>;
  const areReviewsExpanded = album?.id !== null && album?.id !== undefined && expandedReviewsFor === album.id;
  const archiveSummary = <div ref={summaryRef} className="archive-summary-inline">
    <strong>{album?.averageRating == null ? "No ratings yet" : `${album.averageRating.toFixed(1).replace(/\.0$/, "")} / 5 average`}</strong>
    {album?.reviews.length ? <button type="button" aria-expanded={areReviewsExpanded} aria-controls={`archive-reviews-${album.id}`} onClick={() => setExpandedReviewsFor(areReviewsExpanded ? null : album.id)}>{album.reviews.length} review{album.reviews.length === 1 ? "" : "s"}</button> : <span>0 reviews</span>}
  </div>;
  const albumsByAuthor = spotlightAuthor ? [...collection, ...archivedCollection].filter((item) => item.addedBy === spotlightAuthor) : [];
  const albumsByArtist = spotlightArtist ? [...collection, ...archivedCollection].filter((item) => item.artist === spotlightArtist) : [];
  const allAlbums = [...collection, ...archivedCollection];
  const existingUsers = [...new Set(allAlbums.map((item) => item.addedBy))].sort((first, second) => first.localeCompare(second));
  const normalizedQuery = userQuery.trim().toLowerCase();
  const matchingUsers = existingUsers.filter((user) => startsAWord(user, normalizedQuery));
  const matchingAlbums = allAlbums.filter((item, albumIndex, albums) => albums.findIndex((candidate) => candidate.id === item.id) === albumIndex && startsAWord(item.title, normalizedQuery));
  const matchingArtists = [...new Set(allAlbums.map((item) => item.artist))].filter((artist) => startsAWord(artist, normalizedQuery)).sort((first, second) => first.localeCompare(second));

  useEffect(() => {
    if (userSearchOpen) searchInputRef.current?.focus();
  }, [userSearchOpen]);

  useEffect(() => {
    const summary = summaryRef.current;
    const review = summary?.previousElementSibling;
    const collectionPage = summary?.closest<HTMLElement>(".collection-page");
    if (!summary || !(review instanceof HTMLElement) || !review.classList.contains("inline-review") || !collectionPage) return;

    const alignReviewLayout = () => {
      const bandHeight = Number.parseFloat(getComputedStyle(collectionPage, "::before").backgroundSize.split(" ")[1]);
      const isDesktop = window.matchMedia("(min-width: 641px)").matches;
      const previous = review.previousElementSibling;
      const isShortDescription = previous?.classList.contains("collection-description-short");
      if (isDesktop && (previous?.classList.contains("collection-attribution") || isShortDescription)) {
        const bounds = review.getBoundingClientRect();
        const top = bounds.top - collectionPage.getBoundingClientRect().top;
        const currentGap = Number.parseFloat(getComputedStyle(review).marginTop);
        const bandStart = Math.floor((top + bounds.height / 2) / (bandHeight / 2)) * (bandHeight / 2);
        const centeredTop = bandStart + (bandHeight / 2 - bounds.height) / 2;
        let minimumGap = 24;
        const note = isShortDescription ? previous?.querySelector(".album-description") : null;
        if (note) {
          const range = document.createRange();
          range.selectNodeContents(note);
          minimumGap = currentGap + range.getBoundingClientRect().bottom + 8 - bounds.top;
        }
        review.style.setProperty("--archive-review-gap", `${Math.max(minimumGap, currentGap + centeredTop - top)}px`);
      } else {
        review.style.removeProperty("--archive-review-gap");
      }
      const reviewBottom = review.getBoundingClientRect().bottom - collectionPage.getBoundingClientRect().top;
      const cycleStart = Math.floor(reviewBottom / bandHeight) * bandHeight;
      const boundary = reviewBottom - cycleStart >= bandHeight / 2 ? cycleStart + bandHeight : cycleStart;
      const gap = isDesktop ? Math.max(10, boundary + 12 - reviewBottom) : 10;
      summary.style.setProperty("--archive-summary-gap", `${gap}px`);
    };

    const observer = new ResizeObserver(alignReviewLayout);
    observer.observe(review);
    if (review.previousElementSibling) observer.observe(review.previousElementSibling);
    observer.observe(collectionPage);
    alignReviewLayout();
    return () => observer.disconnect();
  }, [album?.id, album?.title, mode, canReview, editingDescription]);

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      const target = event.target as HTMLElement | null;
      if (target?.matches("input, textarea, select") || (target?.matches("button") && !target.matches(".home-description-toggle, .collection-note-close"))) return;
      if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
      event.preventDefault();
      const direction = event.key === "ArrowLeft" ? -1 : 1;
      setUserQuery("");
      setUserSearchOpen(false);
      setEditingDescription(false);
      setIndex((current) => Math.max(0, Math.min(activeCollection.length - 1, current + direction)));
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [activeCollection.length]);

  function selectMode(nextMode: "unchosen" | "archive") {
    setDeleteMessage("");
    setMode(nextMode);
    setIndex(0);
    setUserQuery("");
    setUserSearchOpen(false);
    setEditingDescription(false);
  }

  function move(step: number) {
    setDeleteMessage("");
    setUserQuery("");
    setUserSearchOpen(false);
    setEditingDescription(false);
    setExpandedReviewsFor(null);
    setIndex((current) => Math.max(0, Math.min(activeCollection.length - 1, current + step)));
  }

  async function saveDescription(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!album || album.id === null) return;

    setSavingDescription(true);
    setDescriptionMessage("");
    const response = await fetch(`/api/collections/${collectionId}/items/${album.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ whyAdded: descriptionDraft }),
    });
    const result = await response.json().catch(() => null) as { error?: string; whyAdded?: string } | null;
    setSavingDescription(false);
    if (!response.ok) {
      setDescriptionMessage(result?.error ?? "Could not save the description.");
      return;
    }

    const whyAdded = result?.whyAdded ?? descriptionDraft.trim();
    setCollection((current) => current.map((item) => item.id === album.id ? { ...item, whyAdded } : item));
    setArchivedCollection((current) => current.map((item) => item.id === album.id ? { ...item, whyAdded } : item));
    setEditingDescription(false);
  }

  function updateReview(savedReview: { author: string; body: string; score: number; averageRating: number | null }) {
    if (album?.id === null || album?.id === undefined) return;
    const update = (items: CollectionAlbum[]) => items.map((item) => {
      if (item.id !== album.id) return item;
      const existingReview = item.reviews.find((review) => review.author === savedReview.author);
      const updatedReview = { author: savedReview.author, body: savedReview.body, score: savedReview.score, comments: existingReview?.comments ?? [] };
      return {
        ...item,
        averageRating: savedReview.averageRating,
        reviews: existingReview
          ? item.reviews.map((review) => review.author === savedReview.author ? updatedReview : review)
          : [...item.reviews, updatedReview],
      };
    });
    setCollection(update);
    setArchivedCollection(update);
  }

  async function deleteAlbum() {
    if (!album?.id || deletingAlbum || !window.confirm(`Remove ${album.title} from the collection?`)) return;
    setDeleteMessage("");
    setDeletingAlbum(true);
    try {
      const response = await fetch(`/api/collections/${collectionId}/items/${album.id}`, { method: "DELETE" });
      if (!response.ok) {
        const result = await response.json().catch(() => null) as { error?: string } | null;
        setDeleteMessage(result?.error ?? `Could not remove the ${itemLabel}.`);
        return;
      }
      const remainingCollection = collection.filter((item) => item.id !== album.id);
      const remainingArchive = archivedCollection.filter((item) => item.id !== album.id);
      setCollection(remainingCollection);
      setArchivedCollection(remainingArchive);
      const remaining = mode === "archive" ? remainingArchive : remainingCollection;
      if (!remaining.length && (remainingCollection.length || remainingArchive.length)) {
        setMode(remainingCollection.length ? "unchosen" : "archive");
        setIndex(0);
      } else {
        setIndex((current) => Math.min(current, Math.max(remaining.length - 1, 0)));
      }
    } catch (error) {
      setDeleteMessage(error instanceof Error ? error.message : `Could not remove the ${itemLabel}.`);
    } finally {
      setDeletingAlbum(false);
    }
  }

  function jumpToAlbum(target: CollectionAlbum) {
    const archiveIndex = archivedCollection.findIndex((item) => item.id === target.id);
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
    setEditingDescription(false);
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

  if (!album) return (
    <main className="collection-page collection-empty-page">
      <header className="collection-header"><Link href="/">Home</Link><span>{collectionName === "Shared Group" ? "The collection" : collectionName}</span>{(isOwner || canJoin) && <div className="collection-header-actions">{isOwner && <><CollectionManagement collectionId={collectionId} initialName={collectionName} initialVisibility={visibility} initialJoinRule={joinRule} />{joinRule !== "none" && <InviteCollectionMemberForm collectionId={collectionId} canCreateLink={joinRule === "anyone" || joinRule === "friends"} joinRule={joinRule === "friends" ? "friends" : "anyone"} />}</>}{canJoin && <JoinCollectionButton collectionId={collectionId} />}</div>}{addItemButton}</header>
      <p className="collection-empty">{collection.length || archivedCollection.length ? `No ${mediaType} is selected.` : `This ${mediaType} collection is empty.`}</p>
      <nav className="stage-links" aria-label="Collection navigation"><Link href="/">Home</Link>{profileUsername && mediaType === "album" && <Link href={`/profile/${encodeURIComponent(profileUsername)}#create-collection`}>Create book collection</Link>}{profileUsername ? <Link href={`/profile/${encodeURIComponent(profileUsername)}`}>Profile</Link> : <Link href="/login">Account</Link>}</nav>
    </main>
  );
  const durationLabel = formatAlbumDuration(album.durationMs) ?? "— min";
  const listenedDate = album.listenedOn
    ? new Intl.DateTimeFormat("en-US", { dateStyle: "long", timeZone: "UTC" }).format(new Date(`${album.listenedOn}T00:00:00Z`))
    : null;
  return (
    <CoverPalette imageUrl={album.coverUrl}>
      <main className={`collection-page${mode === "archive" ? " collection-page-archive" : ""}${mediaType === "book" ? " collection-page-book" : ""}`}>
        <header className="collection-header">
          <Link href="/">Home</Link><span>{collectionName === "Shared Group" ? "The collection" : collectionName}</span>
          {(isOwner || canJoin) && <div className="collection-header-actions">{isOwner && <><CollectionManagement collectionId={collectionId} initialName={collectionName} initialVisibility={visibility} initialJoinRule={joinRule} />{joinRule !== "none" && <InviteCollectionMemberForm collectionId={collectionId} canCreateLink={joinRule === "anyone" || joinRule === "friends"} joinRule={joinRule === "friends" ? "friends" : "anyone"} />}</>}{canJoin && <JoinCollectionButton collectionId={collectionId} />}</div>}
        </header>
        <section className="collection-browser" aria-live="polite">
          <div className="collection-cover-area">
            <nav className={`collection-modes${mediaType === "book" ? " book-collection-modes" : ""}`} aria-label="Collection views">
              <button className={mode === "unchosen" ? "selected" : ""} type="button" onClick={() => selectMode("unchosen")}>{mediaType === "book" ? "To Read" : "To Listen"}</button>
              <button className={mode === "archive" ? "selected" : ""} type="button" onClick={() => selectMode("archive")}>History</button>
              {addItemButton}
              <div className={`collection-user-search${userSearchOpen ? " open" : ""}`}>
                <button className="collection-search-toggle" type="button" onClick={() => setUserSearchOpen((open) => !open)} aria-label={userSearchOpen ? "Close user search" : "Search users"} title={userSearchOpen ? "Close user search" : "Search users"}><svg className="search-glyph" viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7" /><path d="m16.5 16.5 4 4" /></svg></button>
                {userSearchOpen && <div className="collection-search-dropdown">
                  <div className="collection-search-input-wrap">
                    <input ref={searchInputRef} id="collection-user-search" type="text" value={userQuery} onChange={(event) => setUserQuery(event.target.value)} autoComplete="off" />
                    {userQuery && <button className="collection-search-clear" type="button" onClick={() => setUserQuery("")} aria-label="Clear search"><span className="search-clear-glyph" aria-hidden="true" /></button>}
                  </div>
                  {userQuery.trim() && <div className="collection-user-results" role="listbox" aria-label="Search results">
                    {matchingUsers.length > 0 && <><span className="collection-search-heading collection-search-users">Users</span>{matchingUsers.map((user) => <button className="collection-search-users" key={`user-${user}`} type="button" role="option" aria-selected={false} onClick={() => selectUser(user)}>{user}</button>)}</>}
                    {matchingArtists.length > 0 && <><span className="collection-search-heading collection-search-artists">{mediaType === "book" ? "Authors" : "Artists"}</span>{matchingArtists.map((artist) => <button className="collection-search-artists" key={`artist-${artist}`} type="button" role="option" aria-selected={false} onClick={() => selectArtist(artist)}>{artist}</button>)}</>}
                    {matchingAlbums.length > 0 && <><span className="collection-search-heading collection-search-albums">{itemLabelPlural[0].toUpperCase() + itemLabelPlural.slice(1)}</span>{matchingAlbums.map((item) => <button className="collection-search-albums" key={`album-${item.id ?? item.title}`} type="button" role="option" aria-selected={false} onClick={() => { setUserQuery(""); setUserSearchOpen(false); jumpToAlbum(item); }}>{item.title}</button>)}</>}
                    {!matchingUsers.length && !matchingArtists.length && !matchingAlbums.length && <span>No matches</span>}
                  </div>}
                </div>}
              </div>
            </nav>
            <button className="collection-cover-link" type="button" disabled={!album.externalUrl} onClick={() => album.externalUrl && window.open(album.externalUrl, "_blank", "noopener,noreferrer")} aria-label={mediaType === "book" ? `Open ${album.title} on Hardcover` : `Open ${album.title} on Spotify`}>
              <span className="collection-cover" role="img" aria-label={`${album.title} cover`} style={album.coverUrl ? { backgroundImage: `url(${album.coverUrl})` } : undefined} />
            </button>
          </div>
          <div key={album.id ?? album.title} className={`collection-details${album.whyAdded.trim().length <= 50 ? " short-description" : ""}`}>
            <h2 className={album.title.length > 32 ? "long-title" : undefined}><span>{album.title}</span></h2>
            <p className="collection-meta"><span className={`album-artist-year${album.artist.length > 40 ? " long-artist" : ""}`}>{album.artist}{album.releaseYear ? `, ${album.releaseYear}` : ""}</span>{mediaType !== "book" && <span className="album-runtime-inline" aria-label={album.durationMs === null ? `${mediaType === "song" ? "Track" : "Album"} length unavailable` : `${mediaType === "song" ? "Track" : "Album"} length ${durationLabel}`}>{durationLabel}</span>}</p>
            <div className="collection-attribution">
              <p className="collection-added">Added by <button type="button" className="collection-added-name" onClick={() => selectUser(album.addedBy)}>{album.addedBy}</button></p>
              {mode === "archive" && listenedDate && <><span className="collection-attribution-divider" aria-hidden="true">-</span><p className="collection-listened">{mediaType === "book" ? "Read" : "Listened"} on {listenedDate}</p></>}
            </div>
              {editingDescription ? <form className="collection-description-edit" onSubmit={saveDescription}>
                <label htmlFor="collection-description-edit">Why did you pick this {mediaType}?</label>
                <textarea id="collection-description-edit" value={descriptionDraft} maxLength={2000} onChange={(event) => setDescriptionDraft(event.target.value)} />
                <div className="collection-description-edit-actions">
                  <button className="save-review" type="submit" disabled={savingDescription}>{savingDescription ? "Saving..." : "Save description"}</button>
                  <button className="collection-action" type="button" onClick={() => { setEditingDescription(false); setDescriptionMessage(""); }}>Cancel</button>
                </div>
                {descriptionMessage && <p className="collection-description-message" role="status">{descriptionMessage}</p>}
              </form> : mode === "archive" && !album.whyAdded.trim() ? null : <ExpandableDescription key={album.id ?? album.title} text={album.whyAdded} limit={mode === "archive" ? 100 : 240} className={`collection-description${mode === "archive" ? ` collection-description-rated collection-description-${album.whyAdded.trim().length <= 50 ? "short" : "long"}` : ""}`} emptyText="¯\_(ツ)_/¯" />}
              {mode === "archive" && canReview && album.id !== null && <InlineReview albumId={album.id} collectionId={collectionId} compact onReviewSaved={updateReview} />}
              {mode === "archive" && archiveSummary}
              {mode === "archive" && areReviewsExpanded && <section className="archive-reviews" id={`archive-reviews-${album.id}`} aria-labelledby={`archive-reviews-heading-${album.id}`}>
                <h3 id={`archive-reviews-heading-${album.id}`}>Reviews</h3>
                {album.reviews.map((review, reviewIndex) => <article key={`${review.author}-${reviewIndex}`}>
                  <strong><Link href={`/profile/${encodeURIComponent(review.author)}`}>{review.author}</Link></strong>
                  {review.score !== null && <RatingStars rating={review.score} label={`${review.score} out of 5`} />}
                  <p>{review.body}</p>
                  {review.comments.map((comment, commentIndex) => <small key={`${comment.author}-${commentIndex}`}>{comment.author}: {comment.body}</small>)}
                </article>)}
              </section>}
              <div className="collection-actions">
                {mediaType !== "book" && album.canEditDescription && <button className="collection-action" type="button" onClick={() => { setDescriptionDraft(album.whyAdded); setDescriptionMessage(""); setEditingDescription(true); }}>{album.whyAdded.trim() ? "Edit description" : `Add ${mediaType === "song" ? "note" : "description"}`}</button>}
              </div>
            <div className="collection-controls">
              <button type="button" onClick={() => move(-1)} disabled={index === 0} aria-label={`Previous ${mediaType}`}>←</button><span>Flip through the collection</span><button type="button" onClick={() => move(1)} disabled={index === activeCollection.length - 1} aria-label={`Next ${mediaType}`}>→</button>
            </div>
            <p className="collection-count">{String(index + 1).padStart(2, "0")} / {String(activeCollection.length).padStart(2, "0")}</p>
            {album.canDelete && <button className="collection-delete" type="button" disabled={deletingAlbum} onClick={deleteAlbum}>{deletingAlbum ? "Removing..." : `Remove ${mediaType}`}</button>}
            {deleteMessage && <p className="collection-delete-message" role="alert">{deleteMessage}</p>}
          </div>
        </section>
        <nav className="stage-links" aria-label="Collection navigation"><Link href="/">Home <span aria-hidden="true">↗</span></Link>{profileUsername && mediaType === "album" && <Link href={`/profile/${encodeURIComponent(profileUsername)}#create-collection`}>Create book collection</Link>}{profileUsername ? <Link href={`/profile/${encodeURIComponent(profileUsername)}`}>Profile</Link> : <Link href="/login">Account</Link>}</nav>
        {(spotlightAuthor || spotlightArtist) && <div className="spotlight-overlay" role="dialog" aria-label={spotlightAuthor ? `${itemLabelPlural} added by ${spotlightAuthor}` : `${itemLabelPlural} by ${spotlightArtist}`}>
          <div className="spotlight-panel">
            <header><strong>{spotlightAuthor ?? spotlightArtist}</strong>{spotlightAuthor ? " added " : " has "}{spotlightAuthor ? albumsByAuthor.length : albumsByArtist.length} {(spotlightAuthor ? albumsByAuthor.length : albumsByArtist.length) === 1 ? itemLabel : itemLabelPlural}{spotlightAuthor && <Link href={`/profile/${encodeURIComponent(spotlightAuthor)}`}>Profile</Link>}<button type="button" className="spotlight-close" onClick={() => { setSpotlightAuthor(null); setSpotlightArtist(null); }} aria-label="Close">×</button></header>
            <ul>
              {(spotlightAuthor ? albumsByAuthor : albumsByArtist).map((item) => <li key={item.id ?? item.title}><button type="button" onClick={() => jumpToAlbum(item)}><span className="spotlight-cover" style={{ backgroundImage: `url(${item.coverUrl})` }} /><span><span>{item.title}</span><small>{item.artist}</small></span></button></li>)}
            </ul>
          </div>
        </div>}
      </main>
    </CoverPalette>
  );
}
