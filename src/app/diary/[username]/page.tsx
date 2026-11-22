import Link from "next/link";
import { notFound } from "next/navigation";
import { DiaryChecklist, type DiaryEntry } from "@/components/diary-checklist";
import { getCurrentUser } from "@/lib/auth";
import { ensureCollectionDailyItems } from "@/lib/collections";
import { getDatabase } from "@/lib/db";
import { getLocalDateKey } from "@/lib/date";

export default async function PublicDiaryPage({ params }: { params: Promise<{ username: string }> }) {
  const { username } = await params;
  const viewer = await getCurrentUser();
  const database = getDatabase();
  const profile = database.prepare("SELECT id, username FROM users WHERE username = ? COLLATE NOCASE").get(username) as { id: number; username: string } | undefined;
  if (!profile) notFound();

  const today = getLocalDateKey();
  const collections = database.prepare(`
    SELECT DISTINCT collections.id
    FROM collections
    LEFT JOIN collection_members AS profile_members ON profile_members.collection_id = collections.id AND profile_members.user_id = ?
    LEFT JOIN collection_members AS viewer_members ON viewer_members.collection_id = collections.id AND viewer_members.user_id = ?
    WHERE (collections.owner_id = ? OR profile_members.user_id IS NOT NULL)
      AND (collections.visibility = 'public' OR collections.system_key = 'shared' OR collections.owner_id = ? OR (collections.is_group = 1 AND viewer_members.user_id IS NOT NULL))
  `).all(profile.id, viewer?.id ?? null, profile.id, viewer?.id ?? null) as Array<{ id: number }>;
  for (const collection of collections) ensureCollectionDailyItems(database, collection.id, today);

  const entryRows = collections.length ? database.prepare(`
    SELECT collection_daily_items.collection_id AS collectionId, collections.name AS collectionName,
      collections.media_type AS mediaType, collection_items.id AS itemId, collection_items.title,
      collection_items.creator,
      CASE WHEN collection_items.cover_content_type IS NOT NULL THEN '/api/collections/' || collection_items.collection_id || '/items/' || collection_items.id || '/cover' ELSE collection_items.cover_url END AS coverUrl,
      collection_daily_items.day, 'done' AS status,
      1 AS reviewed, collection_ratings.score AS rating, collection_reviews.body AS review
    FROM collection_daily_items
    JOIN collections ON collections.id = collection_daily_items.collection_id
    JOIN collection_items ON collection_items.id = collection_daily_items.item_id
    JOIN collection_ratings ON collection_ratings.item_id = collection_items.id AND collection_ratings.user_id = ?
    LEFT JOIN collection_reviews ON collection_reviews.item_id = collection_items.id AND collection_reviews.user_id = ?
    WHERE collection_daily_items.collection_id IN (${collections.map(() => "?").join(", ")})
      AND collection_daily_items.day <= ?
    ORDER BY collection_daily_items.day DESC, collections.name COLLATE NOCASE
  `).all(profile.id, profile.id, ...collections.map((collection) => collection.id), today) as DiaryEntry[] : [];
  const entries: DiaryEntry[] = entryRows.map((entry) => ({ ...entry }));

  return <main className="simple-page diary-page">
    <header className="simple-header"><Link href={`/profile/${encodeURIComponent(profile.username)}`}>Profile</Link><span>Diary</span></header>
    <div className="diary-title"><h1>{profile.username}&apos;s diary</h1><span>{entries.length.toLocaleString()}</span></div>
    {entries.length ? <DiaryChecklist entries={entries} showDates /> : <p className="diary-empty">No completed items yet.</p>}
  </main>;
}