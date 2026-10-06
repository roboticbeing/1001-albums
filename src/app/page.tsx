import Link from "next/link";
import { CoverPalette } from "@/components/cover-palette";
import { DayScroller } from "@/components/day-scroller";
import { ExpandableDescription } from "@/components/expandable-description";
import { InlineReview } from "@/components/inline-review";
import { ensureCollectionDailyItems } from "@/lib/collections";
import { getDatabase, getSharedCollectionId } from "@/lib/db";
import { formatAlbumDuration } from "@/lib/duration";
import { getSpotifyAlbum } from "@/lib/spotify";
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

type HomeAlbum = Omit<typeof fallbackAlbum, "id"> & { id: number | null };

function getNextAlbum(database: ReturnType<typeof getDatabase>, collectionId: number) {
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
          collection_items.release_year AS releaseYear, collection_items.cover_url AS coverUrl, collection_items.external_url AS spotifyUrl,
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
          collection_items.release_year AS releaseYear, collection_items.cover_url AS coverUrl, collection_items.external_url AS spotifyUrl,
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

  const selectedAlbum = getNextAlbum(database, collectionId);
  if (!selectedAlbum) return existing ? { ...existing, coverUrl: existing.coverUrl || albumCoverUrl, spotifyUrl: existing.spotifyUrl || fallbackAlbum.spotifyUrl, addedBy: existing.addedBy || "Unknown", whyAdded: existing.whyAdded || "" } : fallbackAlbum;

  if (!preview && selectedAlbum.id !== null) database.prepare("INSERT INTO collection_daily_items (collection_id, day, item_id) VALUES (?, ?, ?)").run(collectionId, today, selectedAlbum.id);
  return { ...selectedAlbum, coverUrl: selectedAlbum.coverUrl || albumCoverUrl, spotifyUrl: selectedAlbum.spotifyUrl || fallbackAlbum.spotifyUrl, addedBy: selectedAlbum.addedBy || "Unknown", whyAdded: selectedAlbum.whyAdded || "" };
}

export default async function Home({ searchParams }: { searchParams: Promise<{ preview?: string | string[] }> }) {
  const database = getDatabase();
  const collectionId = getSharedCollectionId();
  const user = await getCurrentUser();
  const params = await searchParams;
  const preview = params.preview === "1" || (Array.isArray(params.preview) && params.preview.includes("1"));
  const album = getTodaysAlbum(collectionId, preview);
  const spotifyAlbum = album.spotifyId ? await getSpotifyAlbum(album.spotifyId).catch(() => undefined) : undefined;
  const durationLabel = formatAlbumDuration(spotifyAlbum?.durationMs) ?? "— min";
  const listenDates = (database.prepare("SELECT day FROM collection_daily_items WHERE collection_id = ? ORDER BY day ASC").all(collectionId) as Array<{ day: string }>).map((row) => row.day);

  return (
    <CoverPalette imageUrl={album.coverUrl}>
      <main className="album-stage">
        <DayScroller dates={listenDates} archiveUrl={`/collections/${collectionId}`} />
        <section className="album-view" aria-labelledby="album-heading">
          <div className="cover-column">
            <p className="album-kicker">Album of the Day</p>
            <a className="album-cover-link" href={album.spotifyUrl} target="_blank" rel="noreferrer" aria-label={`Listen to ${album.title} on Spotify`}>
              <span className="album-cover" role="img" aria-label={`${album.title} album cover`} style={{ backgroundImage: `url(${album.coverUrl})` }} />
              <span className="spotify-badge">Listen on Spotify <span aria-hidden="true">↗</span></span>
            </a>
          </div>
          <div className={`album-info${preview ? " preview" : ""}`}>
            <div className="album-details">
              <h2 className={album.title.length > 32 ? "long-title" : undefined} id="album-heading">{album.title}</h2>
                <p className={`album-line${album.artist.length > 40 ? " long-artist" : ""}`}><span className={`album-artist-year${album.artist.length > 40 ? " long-artist" : ""}`}>{album.artist}{album.releaseYear ? `, ${album.releaseYear}` : ""}</span><span className="album-runtime-inline" aria-label={spotifyAlbum?.durationMs ? `Album length ${durationLabel}` : "Album length unavailable"}>{durationLabel}</span></p>
                <p className="submitted-by">Added by <strong>{album.addedBy}</strong></p>
                <div className={`review-layout${album.whyAdded ? "" : " without-description"}`}>
                    {album.whyAdded && <ExpandableDescription text={album.whyAdded} className={album.whyAdded.length <= 50 ? "home-description-short" : undefined} />}
                {album.id !== null && <InlineReview albumId={album.id} collectionId={collectionId} compact={Boolean(album.whyAdded)} />}
              </div>
            </div>
          </div>
        </section>
        <nav className="stage-links" aria-label="Album navigation">
          <Link href="/collection">Collection <span aria-hidden="true">↗</span></Link>
          <Link href="/add">Add album <span aria-hidden="true">+</span></Link>
          {user ? <Link href={`/profile/${encodeURIComponent(user.username)}`}>Profile</Link> : <Link href="/login">Account</Link>}
        </nav>
      </main>
    </CoverPalette>
  );
}
