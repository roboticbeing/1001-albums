import Link from "next/link";
import { CoverPalette } from "@/components/cover-palette";
import { DayScroller } from "@/components/day-scroller";
import { ExpandableDescription } from "@/components/expandable-description";
import { InlineReview } from "@/components/inline-review";
import { getDatabase } from "@/lib/db";
import { formatAlbumDuration } from "@/lib/duration";
import { getSpotifyAlbum } from "@/lib/spotify";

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

function getTodaysAlbum(preview = false): HomeAlbum {
  const database = getDatabase();
  const today = new Date().toISOString().slice(0, 10);
  const existing = database.prepare(`
    SELECT albums.id, albums.spotify_id AS spotifyId, albums.title, albums.artist, albums.release_year AS releaseYear,
      albums.cover_url AS coverUrl, albums.spotify_url AS spotifyUrl,
      users.username AS addedBy, albums.why_added AS whyAdded
    FROM daily_albums
    JOIN albums ON albums.id = daily_albums.album_id
    LEFT JOIN users ON users.id = albums.added_by
    WHERE daily_albums.day = ?
  `).get(today) as HomeAlbum | undefined;
  if (existing && !preview) return { ...existing, coverUrl: existing.coverUrl || albumCoverUrl, spotifyUrl: existing.spotifyUrl || fallbackAlbum.spotifyUrl, addedBy: existing.addedBy || "Unknown", whyAdded: existing.whyAdded || "" };

  const selectedUser = database.prepare(`
    SELECT albums.added_by AS userId, MAX(daily_albums.day) AS lastSelected
    FROM albums
    LEFT JOIN daily_albums ON daily_albums.album_id = albums.id
    WHERE albums.added_by IS NOT NULL
      AND NOT EXISTS (SELECT 1 FROM daily_albums pending WHERE pending.album_id = albums.id)
    GROUP BY albums.added_by
    ORDER BY CASE WHEN lastSelected IS NULL THEN 0 ELSE 1 END, lastSelected ASC, RANDOM()
    LIMIT 1
  `).get() as { userId: number } | undefined;
  const selectedAlbum = selectedUser
    ? database.prepare(`
        SELECT albums.id, albums.spotify_id AS spotifyId, albums.title, albums.artist, albums.release_year AS releaseYear,
          albums.cover_url AS coverUrl, albums.spotify_url AS spotifyUrl,
          users.username AS addedBy, albums.why_added AS whyAdded
        FROM albums
        LEFT JOIN users ON users.id = albums.added_by
        WHERE albums.added_by = ?
          AND NOT EXISTS (SELECT 1 FROM daily_albums pending WHERE pending.album_id = albums.id)
        ORDER BY RANDOM()
        LIMIT 1
      `).get(selectedUser.userId) as HomeAlbum | undefined
    : database.prepare(`
        SELECT albums.id, albums.spotify_id AS spotifyId, albums.title, albums.artist, albums.release_year AS releaseYear,
          albums.cover_url AS coverUrl, albums.spotify_url AS spotifyUrl,
          users.username AS addedBy, albums.why_added AS whyAdded
        FROM albums
        LEFT JOIN users ON users.id = albums.added_by
        WHERE NOT EXISTS (SELECT 1 FROM daily_albums pending WHERE pending.album_id = albums.id)
        ORDER BY RANDOM()
        LIMIT 1
      `).get() as HomeAlbum | undefined;
  if (!selectedAlbum) return existing ? { ...existing, coverUrl: existing.coverUrl || albumCoverUrl, spotifyUrl: existing.spotifyUrl || fallbackAlbum.spotifyUrl, addedBy: existing.addedBy || "Unknown", whyAdded: existing.whyAdded || "" } : fallbackAlbum;

  if (!preview && selectedAlbum.id !== null) database.prepare("INSERT INTO daily_albums (day, album_id) VALUES (?, ?)").run(today, selectedAlbum.id);
  return { ...selectedAlbum, coverUrl: selectedAlbum.coverUrl || albumCoverUrl, spotifyUrl: selectedAlbum.spotifyUrl || fallbackAlbum.spotifyUrl, addedBy: selectedAlbum.addedBy || "Unknown", whyAdded: selectedAlbum.whyAdded || "" };
}

export default async function Home({ searchParams }: { searchParams: Promise<{ preview?: string | string[] }> }) {
  const database = getDatabase();
  const params = await searchParams;
  const preview = params.preview === "1" || (Array.isArray(params.preview) && params.preview.includes("1"));
  const album = getTodaysAlbum(preview);
  const spotifyAlbum = album.spotifyId ? await getSpotifyAlbum(album.spotifyId).catch(() => undefined) : undefined;
  const durationLabel = formatAlbumDuration(spotifyAlbum?.durationMs) ?? "— min";
  const dailyAlbumCount = Number((database.prepare("SELECT COUNT(*) AS count FROM daily_albums").get() as { count: number | bigint }).count);

  return (
    <CoverPalette imageUrl={album.coverUrl}>
      <main className="album-stage">
        <DayScroller dayCount={Math.max(1, dailyAlbumCount)} />
        <section className="album-view" aria-labelledby="album-heading">
          <div className="cover-column">
            <p className="album-kicker">Album of the Day</p>
            <a className="album-cover-link" href={album.spotifyUrl} target="_blank" rel="noreferrer" aria-label={`Listen to ${album.title} on Spotify`}>
              <span className="album-cover" role="img" aria-label={`${album.title} album cover`} style={{ backgroundImage: `url(${album.coverUrl})` }} />
              <span className="spotify-badge">Listen on Spotify <span aria-hidden="true">↗</span></span>
            </a>
          </div>
          <div className="album-info">
            <div className="album-details">
              <h2 className={album.title.length > 32 ? "long-title" : undefined} id="album-heading">{album.title}</h2>
                <p className={`album-line${album.artist.length > 40 ? " long-artist" : ""}`}><span className="album-artist-year">{album.artist}{album.releaseYear ? `, ${album.releaseYear}` : ""}</span><span className="album-runtime-inline" aria-label={spotifyAlbum?.durationMs ? `Album length ${durationLabel}` : "Album length unavailable"}>{durationLabel}</span></p>
                <p className="submitted-by">Added by <strong>{album.addedBy}</strong></p>
                <div className={`review-layout${album.whyAdded ? "" : " without-description"}`}>
                    {album.whyAdded && <ExpandableDescription text={album.whyAdded} className={album.whyAdded.length <= 50 ? "home-description-short" : undefined} />}
                <InlineReview albumId={album.id ?? undefined} compact={Boolean(album.whyAdded)} />
              </div>
            </div>
          </div>
        </section>
        <nav className="stage-links" aria-label="Album navigation">
          <Link href="/collection">Collection <span aria-hidden="true">↗</span></Link>
          <Link href="/add">Add album <span aria-hidden="true">+</span></Link>
        </nav>
      </main>
    </CoverPalette>
  );
}
