import Link from "next/link";
import { notFound } from "next/navigation";
import { CoverPalette } from "@/components/cover-palette";
import { DayScroller } from "@/components/day-scroller";
import { ExpandableDescription } from "@/components/expandable-description";
import { InlineReview } from "@/components/inline-review";
import { DailyMediaPicker } from "@/components/daily-media-picker";
import { ensureCollectionDailyItems } from "@/lib/collections";
import { getDatabase, getSharedCollectionId, getSharedSongsCollectionId } from "@/lib/db";
import { formatAlbumDuration, formatTrackDuration } from "@/lib/duration";
import { getSpotifyAlbum, getSpotifyTrack, searchSpotifyTracks } from "@/lib/spotify";
import { getCurrentUser } from "@/lib/auth";

const albumCoverUrl = "https://i.scdn.co/image/ab67616d00001e02da7b326bd7ffa7b6b95b0660";
const fallbackAlbum = {
  id: null,
  spotifyId: "75ol9OP8bJaRqzGimpFHDm",
  title: "In the Court of the Crimson King",
  artist: "King Crimson",
  releaseYear: 1969,
  coverUrl: albumCoverUrl,
  spotifyUrl: "https://open.spotify.com/album/75ol9OP8bJaRqzGimpFHDm",
  addedBy: "Jess",
  whyAdded: "A first listen for the shared rotation.",
};

type HomeAlbum = Omit<typeof fallbackAlbum, "id" | "spotifyId" | "coverUrl" | "spotifyUrl"> & {
  id: number | null;
  spotifyId: string | null;
  coverUrl: string | null;
  coverContentType?: string | null;
  spotifyUrl: string | null;
};
type BookDayCollection = { id: number; name: string };

function getNextCollectionItem(database: ReturnType<typeof getDatabase>, collectionId: number) {
  const selectedUser = database.prepare(`
    SELECT collection_items.added_by AS userId, MAX(collection_daily_items.day) AS lastSelected
    FROM collection_items
    LEFT JOIN collection_daily_items ON collection_daily_items.item_id = collection_items.id
    WHERE collection_items.collection_id = ? AND collection_items.added_by IS NOT NULL
      AND NOT EXISTS (SELECT 1 FROM collection_daily_items pending WHERE pending.collection_id = ? AND pending.item_id = collection_items.id)
    GROUP BY collection_items.added_by
    ORDER BY CASE WHEN lastSelected IS NULL THEN 0 ELSE 1 END, lastSelected ASC, RANDOM()
    LIMIT 1
  `).get(collectionId, collectionId) as { userId: number } | undefined;

  return selectedUser
    ? database.prepare(`
        SELECT collection_items.id, collection_items.provider_item_id AS spotifyId, collection_items.title, collection_items.creator AS artist,
          collection_items.release_year AS releaseYear, collection_items.cover_url AS coverUrl, collection_items.cover_content_type AS coverContentType,
          collection_items.external_url AS spotifyUrl,
          users.username AS addedBy, collection_items.why_added AS whyAdded
        FROM collection_items
        LEFT JOIN users ON users.id = collection_items.added_by
        WHERE collection_items.collection_id = ? AND collection_items.added_by = ?
          AND NOT EXISTS (SELECT 1 FROM collection_daily_items pending WHERE pending.collection_id = ? AND pending.item_id = collection_items.id)
        ORDER BY RANDOM()
        LIMIT 1
      `).get(collectionId, selectedUser.userId, collectionId) as HomeAlbum | undefined
    : database.prepare(`
        SELECT collection_items.id, collection_items.provider_item_id AS spotifyId, collection_items.title, collection_items.creator AS artist,
          collection_items.release_year AS releaseYear, collection_items.cover_url AS coverUrl, collection_items.cover_content_type AS coverContentType,
          collection_items.external_url AS spotifyUrl,
          users.username AS addedBy, collection_items.why_added AS whyAdded
        FROM collection_items
        LEFT JOIN users ON users.id = collection_items.added_by
        WHERE collection_items.collection_id = ?
          AND NOT EXISTS (SELECT 1 FROM collection_daily_items pending WHERE pending.collection_id = ? AND pending.item_id = collection_items.id)
        ORDER BY RANDOM()
        LIMIT 1
      `).get(collectionId, collectionId) as HomeAlbum | undefined;
}

function getTodaysAlbum(collectionId: number, preview = false): HomeAlbum {
  const database = getDatabase();
  const today = new Date().toISOString().slice(0, 10);
  if (!preview) ensureCollectionDailyItems(database, collectionId, today);
  const existing = database.prepare(`
    SELECT collection_items.id, collection_items.provider_item_id AS spotifyId, collection_items.title, collection_items.creator AS artist,
      collection_items.release_year AS releaseYear, collection_items.cover_url AS coverUrl, collection_items.external_url AS spotifyUrl,
      users.username AS addedBy, collection_items.why_added AS whyAdded
    FROM collection_daily_items
    JOIN collection_items ON collection_items.id = collection_daily_items.item_id
    LEFT JOIN users ON users.id = collection_items.added_by
    WHERE collection_daily_items.collection_id = ? AND collection_daily_items.day = ?
  `).get(collectionId, today) as HomeAlbum | undefined;
  if (existing && !preview) return { ...existing, coverUrl: existing.coverUrl || albumCoverUrl, spotifyUrl: existing.spotifyUrl || fallbackAlbum.spotifyUrl, addedBy: existing.addedBy || "Unknown", whyAdded: existing.whyAdded || "" };

  const selectedAlbum = getNextCollectionItem(database, collectionId);
  if (!selectedAlbum) return existing ? { ...existing, coverUrl: existing.coverUrl || albumCoverUrl, spotifyUrl: existing.spotifyUrl || fallbackAlbum.spotifyUrl, addedBy: existing.addedBy || "Unknown", whyAdded: existing.whyAdded || "" } : fallbackAlbum;

  if (!preview && selectedAlbum.id !== null) database.prepare("INSERT INTO collection_daily_items (collection_id, day, item_id) VALUES (?, ?, ?)").run(collectionId, today, selectedAlbum.id);
  return { ...selectedAlbum, coverUrl: selectedAlbum.coverUrl || albumCoverUrl, spotifyUrl: selectedAlbum.spotifyUrl || fallbackAlbum.spotifyUrl, addedBy: selectedAlbum.addedBy || "Unknown", whyAdded: selectedAlbum.whyAdded || "" };
}

function getNextSong(database: ReturnType<typeof getDatabase>, collectionId: number) {
  const selectedUser = database.prepare(`
    SELECT collection_items.added_by AS userId, MAX(collection_daily_items.day) AS lastSelected
    FROM collection_items
    LEFT JOIN collection_daily_items ON collection_daily_items.item_id = collection_items.id
    WHERE collection_items.collection_id = ? AND collection_items.added_by IS NOT NULL
      AND NOT EXISTS (SELECT 1 FROM collection_daily_items pending WHERE pending.collection_id = ? AND pending.item_id = collection_items.id)
    GROUP BY collection_items.added_by
    ORDER BY CASE WHEN lastSelected IS NULL THEN 0 ELSE 1 END, lastSelected ASC, RANDOM()
    LIMIT 1
  `).get(collectionId, collectionId) as { userId: number } | undefined;
  const selectColumns = `
    SELECT collection_items.id, REPLACE(collection_items.provider_item_id, 'spotify:track:', '') AS spotifyId,
      collection_items.title, collection_items.creator AS artist, collection_items.release_year AS releaseYear,
      collection_items.cover_url AS coverUrl, collection_items.external_url AS spotifyUrl,
      users.username AS addedBy, collection_items.why_added AS whyAdded
    FROM collection_items
    LEFT JOIN users ON users.id = collection_items.added_by
  `;
  const row = selectedUser
    ? database.prepare(`${selectColumns}
        WHERE collection_items.collection_id = ? AND collection_items.added_by = ?
          AND NOT EXISTS (SELECT 1 FROM collection_daily_items pending WHERE pending.collection_id = ? AND pending.item_id = collection_items.id)
        ORDER BY RANDOM() LIMIT 1
      `).get(collectionId, selectedUser.userId, collectionId) as HomeAlbum | undefined
    : database.prepare(`${selectColumns}
        WHERE collection_items.collection_id = ?
          AND NOT EXISTS (SELECT 1 FROM collection_daily_items pending WHERE pending.collection_id = ? AND pending.item_id = collection_items.id)
        ORDER BY RANDOM() LIMIT 1
      `).get(collectionId, collectionId) as HomeAlbum | undefined;
  return row ? { ...row, addedBy: row.addedBy || "Unknown", whyAdded: row.whyAdded || "" } : undefined;
}

function getTodaysSong(collectionId: number, preview = false): HomeAlbum | null {
  const database = getDatabase();
  const today = new Date().toISOString().slice(0, 10);
  if (!preview) ensureCollectionDailyItems(database, collectionId, today);
  const existing = database.prepare(`
    SELECT collection_items.id, REPLACE(collection_items.provider_item_id, 'spotify:track:', '') AS spotifyId,
      collection_items.title, collection_items.creator AS artist, collection_items.release_year AS releaseYear,
      collection_items.cover_url AS coverUrl, collection_items.external_url AS spotifyUrl,
      users.username AS addedBy, collection_items.why_added AS whyAdded
    FROM collection_daily_items
    JOIN collection_items ON collection_items.id = collection_daily_items.item_id
    LEFT JOIN users ON users.id = collection_items.added_by
    WHERE collection_daily_items.collection_id = ? AND collection_daily_items.day = ?
  `).get(collectionId, today) as HomeAlbum | undefined;
  if (existing && !preview) return { ...existing, addedBy: existing.addedBy || "Unknown", whyAdded: existing.whyAdded || "" };

  const selectedSong = getNextSong(database, collectionId);
  if (!selectedSong) return existing ? { ...existing, addedBy: existing.addedBy || "Unknown", whyAdded: existing.whyAdded || "" } : null;
  if (!preview && selectedSong.id !== null) database.prepare("INSERT INTO collection_daily_items (collection_id, day, item_id) VALUES (?, ?, ?)").run(collectionId, today, selectedSong.id);
  return selectedSong;
}

function getTodaysBook(collectionId: number, preview = false): HomeAlbum | null {
  const database = getDatabase();
  const today = new Date().toISOString().slice(0, 10);
  if (!preview) ensureCollectionDailyItems(database, collectionId, today);
  const existing = database.prepare(`
    SELECT collection_items.id, collection_items.provider_item_id AS spotifyId, collection_items.title,
      collection_items.creator AS artist, collection_items.release_year AS releaseYear,
      collection_items.cover_url AS coverUrl, collection_items.cover_content_type AS coverContentType,
      collection_items.external_url AS spotifyUrl, users.username AS addedBy, collection_items.why_added AS whyAdded
    FROM collection_daily_items
    JOIN collection_items ON collection_items.id = collection_daily_items.item_id
    LEFT JOIN users ON users.id = collection_items.added_by
    WHERE collection_daily_items.collection_id = ? AND collection_daily_items.day = ?
  `).get(collectionId, today) as HomeAlbum | undefined;
  const prepareBook = (book: HomeAlbum) => ({
    ...book,
    coverUrl: book.coverContentType || book.coverUrl
      ? `/api/collections/${collectionId}/items/${book.id}/cover`
      : null,
    addedBy: book.addedBy || "Unknown",
    whyAdded: book.whyAdded || "",
  });
  if (existing && !preview) return prepareBook(existing);

  const selectedBook = getNextCollectionItem(database, collectionId);
  if (!selectedBook) return existing ? prepareBook(existing) : null;
  if (!preview && selectedBook.id !== null) database.prepare("INSERT INTO collection_daily_items (collection_id, day, item_id) VALUES (?, ?, ?)").run(collectionId, today, selectedBook.id);
  return prepareBook(selectedBook);
}

export default async function Home({ searchParams }: { searchParams: Promise<{ preview?: string | string[]; type?: string | string[]; collectionId?: string | string[] }> }) {
  const database = getDatabase();
  const user = await getCurrentUser();
  const params = await searchParams;
  const preview = params.preview === "1" || (Array.isArray(params.preview) && params.preview.includes("1"));
  const isSongMode = params.type === "song" || (Array.isArray(params.type) && params.type.includes("song"));
  const isBookMode = !isSongMode && (params.type === "book" || (Array.isArray(params.type) && params.type.includes("book")));
  const bookCollections = user ? (database.prepare(`
    SELECT collections.id, collections.name
    FROM collections
    WHERE collections.media_type = 'book'
      AND (collections.owner_id = ? OR EXISTS (
        SELECT 1 FROM collection_members WHERE collection_members.collection_id = collections.id AND collection_members.user_id = ?
      ))
    ORDER BY collections.name COLLATE NOCASE, collections.id
  `).all(user.id, user.id) as BookDayCollection[]).map((collection) => ({ id: collection.id, name: collection.name })) : [];
  const requestedCollectionId = Array.isArray(params.collectionId) ? params.collectionId[0] : params.collectionId;
  const numericCollectionId = requestedCollectionId === undefined ? undefined : Number(requestedCollectionId);
  const activeBookCollection = isBookMode
    ? numericCollectionId === undefined
      ? bookCollections[0]
      : bookCollections.find((collection) => collection.id === numericCollectionId)
    : undefined;
  if (isBookMode && !activeBookCollection) notFound();
  const collectionId = isSongMode ? getSharedSongsCollectionId() : isBookMode ? activeBookCollection!.id : getSharedCollectionId();
  const album = isSongMode || isBookMode ? null : getTodaysAlbum(collectionId, preview);
  const song = isSongMode ? getTodaysSong(collectionId, preview) : null;
  const book = isBookMode ? getTodaysBook(collectionId, preview) : null;
  if ((isSongMode && !song) || (isBookMode && !book)) {
    const emptyMedia = isBookMode ? "book" : "song";
    const emptyTitle = isBookMode ? `No books in ${activeBookCollection!.name} yet` : "No songs in the rotation yet";
    return <CoverPalette imageUrl={null}>
      <main className="album-stage song-day-empty-page">
        <DailyMediaPicker active={emptyMedia} bookCollections={bookCollections} activeBookCollectionId={activeBookCollection?.id} />
        <section className="song-day-empty">
          <p className="album-kicker">{isBookMode ? "Book" : "Song"} of the Day</p>
          <h1>{emptyTitle}</h1>
          <p className="simple-copy">{isBookMode ? "Add a book to start this collection’s reading rotation." : "Add a song to start the shared listening rotation."}</p>
          <Link className="song-day-empty-add" href={`/add?collectionId=${collectionId}&mediaType=${emptyMedia}`}>Add the first {emptyMedia} <span aria-hidden="true">+</span></Link>
        </section>
        <nav className="stage-links" aria-label={`${isBookMode ? "Book" : "Song"} navigation`}>
          <Link href={`/collections/${collectionId}`}>{isBookMode ? "Books" : "Songs"} <span aria-hidden="true">↗</span></Link>
          {user ? <Link href={`/profile/${encodeURIComponent(user.username)}`}>Profile</Link> : <Link href="/login">Account</Link>}
        </nav>
      </main>
    </CoverPalette>;
  }

  const item = song ?? book ?? album!;
  const spotifyAlbum = !isSongMode && !isBookMode && item.spotifyId ? await getSpotifyAlbum(item.spotifyId).catch(() => undefined) : undefined;
  const spotifyTrack = isSongMode && item.spotifyId ? await getSpotifyTrack(item.spotifyId).catch(() => undefined) : undefined;
  const searchedSong = isSongMode && item.spotifyId && typeof spotifyTrack?.duration_ms !== "number"
    ? (await searchSpotifyTracks(`${item.title} ${item.artist}`).catch(() => [])).find((track) => track.id === item.spotifyId)
    : undefined;
  const durationLabel = isSongMode
    ? formatTrackDuration(spotifyTrack?.duration_ms ?? searchedSong?.duration_ms) ?? "—:—"
    : isBookMode ? null : formatAlbumDuration(spotifyAlbum?.durationMs) ?? "— min";
  const coverUrl = isSongMode
    ? item.coverUrl ?? spotifyTrack?.album.images[0]?.url ?? null
    : isBookMode
      ? item.coverUrl
      : item.coverUrl;
  const itemUrl = item.spotifyUrl ?? (isBookMode ? `/collections/${collectionId}` : isSongMode && item.spotifyId ? `https://open.spotify.com/track/${item.spotifyId}` : fallbackAlbum.spotifyUrl);
  const listenDates = (database.prepare("SELECT day FROM collection_daily_items WHERE collection_id = ? ORDER BY day ASC").all(collectionId) as Array<{ day: string }>).map((row) => row.day);

  return (
    <CoverPalette imageUrl={coverUrl}>
      <main className="album-stage">
        <DayScroller dates={listenDates} archiveUrl={`/collections/${collectionId}`} />
        <section className={`album-view${isSongMode ? " song-view" : isBookMode ? " book-view" : ""}`} aria-labelledby="album-heading">
          <div className="cover-column">
            <DailyMediaPicker active={isBookMode ? "book" : isSongMode ? "song" : "album"} bookCollections={bookCollections} activeBookCollectionId={activeBookCollection?.id} />
            <a className="album-cover-link" href={itemUrl} target={item.spotifyUrl ? "_blank" : undefined} rel={item.spotifyUrl ? "noreferrer" : undefined} aria-label={isBookMode ? `View ${item.title} on Hardcover` : `Listen to ${item.title} on Spotify`}>
              <span className="album-cover" role="img" aria-label={`${item.title} ${isSongMode ? "single" : isBookMode ? "book" : "album"} cover`} style={coverUrl ? { backgroundImage: `url(${coverUrl})` } : undefined} />
              <span className="spotify-badge">{isBookMode ? item.spotifyUrl ? "View on Hardcover" : "View collection" : "Listen on Spotify"} <span aria-hidden="true">↗</span></span>
            </a>
          </div>
          <div className={`album-info${preview ? " preview" : ""}`}>
            <div className="album-details">
              <h2 className={item.title.length > 32 ? "long-title" : undefined} id="album-heading">{item.title}</h2>
                <p className={`album-line${item.artist.length > 40 ? " long-artist" : ""}`}><span className={`album-artist-year${item.artist.length > 40 ? " long-artist" : ""}`}>{item.artist}{item.releaseYear ? `, ${item.releaseYear}` : ""}</span>{durationLabel && <span className="album-runtime-inline" aria-label={isSongMode ? `Track length ${durationLabel}` : spotifyAlbum?.durationMs ? `Album length ${durationLabel}` : "Album length unavailable"}>{durationLabel}</span>}</p>
                <p className="submitted-by">Added by <strong>{item.addedBy}</strong></p>
                <div className={`review-layout${item.whyAdded ? "" : " without-description"}`}>
                    {item.whyAdded && <ExpandableDescription text={item.whyAdded} className={item.whyAdded.length <= 50 ? "home-description-short" : undefined} />}
                {item.id !== null && <InlineReview albumId={item.id} collectionId={collectionId} compact={Boolean(item.whyAdded)} />}
              </div>
            </div>
          </div>
        </section>
        <nav className="stage-links" aria-label={`${isBookMode ? "Book" : isSongMode ? "Song" : "Album"} navigation`}>
          <Link href={isSongMode || isBookMode ? `/collections/${collectionId}` : "/collection"}>{isBookMode ? "Books" : isSongMode ? "Songs" : "Collection"} <span aria-hidden="true">↗</span></Link>
          <Link href={`/add?collectionId=${collectionId}&mediaType=${isBookMode ? "book" : isSongMode ? "song" : "album"}`}>Add {isBookMode ? "book" : isSongMode ? "song" : "album"} <span aria-hidden="true">+</span></Link>
          {user ? <Link href={`/profile/${encodeURIComponent(user.username)}`}>Profile</Link> : <Link href="/login">Account</Link>}
        </nav>
      </main>
    </CoverPalette>
  );
}
