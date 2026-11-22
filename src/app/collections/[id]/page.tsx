import { notFound } from "next/navigation";
import { CollectionBrowser, type CollectionAlbum } from "@/components/collection-browser";
import { getCurrentUser } from "@/lib/auth";
import { ensureCollectionDailyItems, getCollectionAccess } from "@/lib/collections";
import { getDatabase } from "@/lib/db";
import { getLocalDateKey } from "@/lib/date";
import { getSpotifyAlbum, getSpotifyTrack } from "@/lib/spotify";

type CollectionItemRow = {
  id: number;
  provider_item_id: string | null;
  title: string;
  creator: string;
  release_year: number | null;
  cover_url: string | null;
  cover_content_type: string | null;
  external_url: string | null;
  added_by: string;
  added_by_id: number | null;
  why_added: string | null;
  average_rating: number | null;
  listened_on: string | null;
  last_listened_on: string | null;
};

export default async function AlbumCollectionPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ day?: string | string[] }> }) {
  const { id } = await params;
  const collectionId = Number(id);
  if (!Number.isSafeInteger(collectionId) || collectionId < 1) notFound();
  const user = await getCurrentUser();
  const access = getCollectionAccess(collectionId, user?.id);
  if (!access) notFound();
  const mediaType = access.collection.media_type;
  if (mediaType !== "album" && mediaType !== "book" && mediaType !== "song") notFound();

  const database = getDatabase();
  const today = getLocalDateKey();
  ensureCollectionDailyItems(database, collectionId, today);
  const query = await searchParams;
  const selectedArchiveDay = typeof query.day === "string" && /^\d{4}-\d{2}-\d{2}$/.test(query.day) ? query.day : undefined;
  const addedByFallback = access.collection.system_key === "shared" ? "Jess" : "Unknown";
  const itemRows = database.prepare(`
    SELECT collection_items.id, collection_items.provider_item_id, collection_items.title, collection_items.creator,
      collection_items.release_year, collection_items.cover_url, collection_items.cover_content_type, collection_items.external_url,
      collection_items.added_by AS added_by_id, collection_items.why_added,
      COALESCE(users.username, ?) AS added_by, AVG(collection_ratings.score) AS average_rating,
      daily_items.listened_on, daily_items.last_listened_on
    FROM collection_items
    LEFT JOIN users ON users.id = collection_items.added_by
    LEFT JOIN collection_ratings ON collection_ratings.item_id = collection_items.id
    LEFT JOIN (
      SELECT collection_id, item_id, MIN(day) AS listened_on, MAX(day) AS last_listened_on
      FROM collection_daily_items GROUP BY collection_id, item_id
    ) AS daily_items ON daily_items.collection_id = collection_items.collection_id AND daily_items.item_id = collection_items.id
    WHERE collection_items.collection_id = ?
    GROUP BY collection_items.id
    ORDER BY CASE WHEN daily_items.listened_on IS NULL THEN 0 ELSE 1 END,
      daily_items.last_listened_on DESC, collection_items.created_at DESC, collection_items.id DESC
  `).all(addedByFallback, collectionId) as CollectionItemRow[];
  const reviewRows = database.prepare(`
    SELECT collection_reviews.item_id, collection_reviews.id, collection_reviews.body,
      collection_ratings.score AS score,
      COALESCE(users.username, 'Member') AS author, collection_comments.body AS comment_body,
      COALESCE(comment_users.username, 'Member') AS comment_author
    FROM collection_reviews
    LEFT JOIN users ON users.id = collection_reviews.user_id
    LEFT JOIN collection_ratings ON collection_ratings.item_id = collection_reviews.item_id AND collection_ratings.user_id = collection_reviews.user_id
    LEFT JOIN collection_comments ON collection_comments.review_id = collection_reviews.id
    LEFT JOIN users AS comment_users ON comment_users.id = collection_comments.user_id
    WHERE collection_reviews.item_id IN (SELECT id FROM collection_items WHERE collection_id = ?)
    ORDER BY collection_reviews.created_at DESC, collection_comments.created_at ASC
  `).all(collectionId) as Array<{ item_id: number; id: number; body: string; score: number | null; author: string; comment_body: string | null; comment_author: string }>;
  const reviewsByItem = new Map<number, CollectionAlbum["reviews"]>();
  for (const row of reviewRows) {
    const reviews = reviewsByItem.get(row.item_id) ?? [];
    const scorePrefix = row.score === null ? null : `${row.score}/5`;
    const body = scorePrefix && row.body.startsWith(scorePrefix)
      ? row.body.slice(scorePrefix.length).replace(/^ - /, "")
      : row.body;
    let review = reviews.find((item) => item.author === row.author);
    if (!review) {
      review = { author: row.author, body, score: row.score, comments: [] };
      reviews.push(review);
    }
    if (row.comment_body) review.comments.push({ author: row.comment_author, body: row.comment_body });
    reviewsByItem.set(row.item_id, reviews);
  }

  async function refreshItems(items: CollectionItemRow[]) {
    const refreshed: Array<CollectionItemRow & { duration_ms: number | null }> = [];
    for (let start = 0; start < items.length; start += 3) {
      const batch = await Promise.all(items.slice(start, start + 3).map(async (item) => {
        if (!item.provider_item_id || mediaType === "book") return { ...item, duration_ms: null };
        if (mediaType === "song") {
          const spotifyId = item.provider_item_id.replace(/^spotify:track:/, "");
          const spotifyTrack = await getSpotifyTrack(spotifyId).catch(() => undefined);
          if (!spotifyTrack) return { ...item, duration_ms: null };
          const creator = spotifyTrack.artists.map((artist) => artist.name).join(", ") || item.creator;
          if (creator !== item.creator) database.prepare("UPDATE collection_items SET creator = ? WHERE id = ? AND collection_id = ?").run(creator, item.id, collectionId);
          return { ...item, creator, duration_ms: spotifyTrack.duration_ms };
        }
        const spotifyAlbum = await getSpotifyAlbum(item.provider_item_id).catch(() => undefined);
        if (!spotifyAlbum) return { ...item, duration_ms: null };
        const creator = spotifyAlbum.artists.map((artist) => artist.name).join(", ") || item.creator;
        if (creator !== item.creator) database.prepare("UPDATE collection_items SET creator = ? WHERE id = ? AND collection_id = ?").run(creator, item.id, collectionId);
        return { ...item, creator, duration_ms: spotifyAlbum.durationMs ?? null };
      }));
      refreshed.push(...batch);
    }
    return refreshed;
  }

  const refreshedItems = await refreshItems(itemRows);
  const mapAlbum = (item: (typeof refreshedItems)[number]): CollectionAlbum => ({
    id: item.id,
    title: item.title,
    artist: item.creator,
    releaseYear: item.release_year,
    coverUrl: item.cover_content_type || (mediaType === "book" && item.cover_url) ? `/api/collections/${collectionId}/items/${item.id}/cover` : item.cover_url,
    externalUrl: item.external_url,
    addedBy: item.added_by,
    canDelete: access.isOwner || (item.added_by_id === user?.id && (access.isMember || access.collection.visibility === "public")),
    canEditDescription: access.isOwner,
    whyAdded: item.why_added ?? "",
    averageRating: item.average_rating,
    reviews: reviewsByItem.get(item.id) ?? [],
    durationMs: item.duration_ms,
    listenedOn: item.listened_on,
  });
  const albums = refreshedItems.filter((item) => item.listened_on === null).map(mapAlbum);
  const archive = refreshedItems.filter((item) => item.listened_on !== null).map(mapAlbum);

  return (
    <CollectionBrowser
      key={`${collectionId}:${selectedArchiveDay ?? "queue"}`}
      albums={albums}
      archive={archive}
      selectedArchiveDay={selectedArchiveDay}
      collectionId={collectionId}
      collectionName={access.collection.name}
      mediaType={mediaType}
      visibility={access.collection.visibility}
      joinRule={access.collection.join_rule}
      canJoin={access.canJoin}
      canAddItems={access.canAddItems}
      canReview={access.canReview}
      isOwner={access.isOwner}
      profileUsername={user?.username}
    />
  );
}