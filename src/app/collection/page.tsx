import { CollectionBrowser, type CollectionAlbum } from "@/components/collection-browser";
import { getCurrentUser } from "@/lib/auth";
import { getDatabase } from "@/lib/db";
import { getSpotifyAlbum } from "@/lib/spotify";

const firstAlbum: CollectionAlbum = {
  title: "In the Court of the Crimson King",
  artist: "King Crimson",
  releaseYear: 1969,
  coverUrl: "https://i.scdn.co/image/ab67616d00001e02da7b326bd7ffa7b6b95b0660",
  spotifyUrl: "https://open.spotify.com/album/75ol9OP8bJaRqzGimpFHDm",
  addedBy: "Jess",
  id: null,
  canDelete: false,
  averageRating: null,
  reviews: [],
  durationMs: null,
  whyAdded: "A first listen for the shared rotation.",
};

function readAll(statement: unknown) {
  const readRows = (statement as any)["all"];
  return Reflect.apply(readRows, statement, []) as unknown[];
}

export default async function CollectionPage() {
  const user = await getCurrentUser();
  const database = getDatabase();
  const unplayedAlbums = readAll(database.prepare(`
    SELECT albums.id, albums.spotify_id, albums.title, albums.artist, albums.release_year, albums.cover_url, albums.spotify_url, albums.why_added, albums.added_by, COALESCE(users.username, 'Jess') AS added_by_name
    FROM albums LEFT JOIN users ON users.id = albums.added_by
    WHERE NOT EXISTS (SELECT 1 FROM daily_albums WHERE daily_albums.album_id = albums.id)
    ORDER BY albums.created_at DESC, albums.id DESC
  `)) as Array<{ id: number; spotify_id: string | null; title: string; artist: string; release_year: number | null; cover_url: string | null; spotify_url: string | null; why_added: string | null; added_by: number | null; added_by_name: string }>;
  const playedAlbums = readAll(database.prepare(`
    SELECT albums.id, albums.spotify_id, albums.title, albums.artist, albums.release_year, albums.cover_url, albums.spotify_url, albums.why_added, albums.added_by, COALESCE(users.username, 'Jess') AS added_by_name, AVG(ratings.score) AS average_rating
    FROM albums LEFT JOIN users ON users.id = albums.added_by LEFT JOIN ratings ON ratings.album_id = albums.id
    WHERE EXISTS (SELECT 1 FROM daily_albums WHERE daily_albums.album_id = albums.id)
    GROUP BY albums.id ORDER BY albums.created_at DESC, albums.id DESC
  `)) as Array<{ id: number; spotify_id: string | null; title: string; artist: string; release_year: number | null; cover_url: string | null; spotify_url: string | null; why_added: string | null; added_by: number | null; added_by_name: string; average_rating: number | null }>;
  const reviewRows = readAll(database.prepare(`
    SELECT reviews.album_id, reviews.body, COALESCE(users.username, 'Member') AS author, comments.body AS comment_body, COALESCE(comment_users.username, 'Member') AS comment_author
    FROM reviews LEFT JOIN users ON users.id = reviews.user_id LEFT JOIN comments ON comments.review_id = reviews.id LEFT JOIN users AS comment_users ON comment_users.id = comments.user_id
    ORDER BY reviews.created_at DESC, comments.created_at ASC
  `)) as Array<{ album_id: number; body: string; author: string; comment_body: string | null; comment_author: string }>;
  const reviewsByAlbum = new Map<number, CollectionAlbum["reviews"]>();
  for (const row of reviewRows) {
    const reviews = reviewsByAlbum.get(row.album_id) ?? [];
    let review = reviews.find((item) => item.author === row.author && item.body === row.body);
    if (!review) {
      review = { author: row.author, body: row.body, comments: [] };
      reviews.push(review);
    }
    if (row.comment_body) review.comments.push({ author: row.comment_author, body: row.comment_body });
    reviewsByAlbum.set(row.album_id, reviews);
  }
  async function refreshAlbums<T extends { spotify_id: string | null; spotify_url: string | null; artist: string; id: number }>(albums: T[]) {
    const refreshedAlbums: Array<T & { duration_ms: number | null }> = [];
    for (let start = 0; start < albums.length; start += 3) {
      const batch = await Promise.all(albums.slice(start, start + 3).map(async (album) => {
        let spotifyId = album.spotify_id;
        if (!spotifyId && album.spotify_url) {
          try {
            const path = new URL(album.spotify_url).pathname.split("/").filter(Boolean);
            const albumPathIndex = path.indexOf("album");
            spotifyId = albumPathIndex >= 0 ? path[albumPathIndex + 1] ?? null : null;
          } catch {
            spotifyId = null;
          }
        }
        if (!spotifyId) return { ...album, duration_ms: null };
        const spotifyAlbum = await getSpotifyAlbum(spotifyId).catch(() => undefined);
        if (!spotifyAlbum) return { ...album, duration_ms: null };
        const artist = spotifyAlbum.artists.map((item) => item.name).join(", ") || album.artist;
        if (artist !== album.artist) database.prepare("UPDATE albums SET artist = ? WHERE id = ?").run(artist, album.id);
        return { ...album, artist, duration_ms: spotifyAlbum.durationMs ?? null };
      }));
      refreshedAlbums.push(...batch);
      }
    return refreshedAlbums;
  }
  const [refreshedUnplayed, refreshedPlayed] = await Promise.all([refreshAlbums(unplayedAlbums), refreshAlbums(playedAlbums)]);
  const mapAlbum = (album: (typeof refreshedUnplayed)[number] | (typeof refreshedPlayed)[number]): CollectionAlbum => ({ id: album.id, title: album.title, artist: album.artist, releaseYear: album.release_year, coverUrl: album.cover_url ?? firstAlbum.coverUrl, spotifyUrl: album.spotify_url ?? firstAlbum.spotifyUrl, addedBy: album.added_by_name, canDelete: album.added_by === user?.id, whyAdded: album.why_added ?? "", averageRating: "average_rating" in album ? album.average_rating : null, reviews: reviewsByAlbum.get(album.id) ?? [], durationMs: album.duration_ms });
  const collection: CollectionAlbum[] = refreshedUnplayed.length ? refreshedUnplayed.map(mapAlbum) : [firstAlbum];
  const archive: CollectionAlbum[] = refreshedPlayed.map(mapAlbum);

  return (
    <CollectionBrowser albums={collection} archive={archive} />
  );
}
