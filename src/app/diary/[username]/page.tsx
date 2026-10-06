import Link from "next/link";
import { notFound } from "next/navigation";
import { DiaryChecklist, type DiaryEntry } from "@/components/diary-checklist";
import { getCurrentUser } from "@/lib/auth";
import { ensureCollectionDailyItems } from "@/lib/collections";
import { getDatabase } from "@/lib/db";

export default async function PublicDiaryPage({ params }: { params: Promise<{ username: string }> }) {
  const { username } = await params;
  const viewer = await getCurrentUser();
  const database = getDatabase();
  const profile = database.prepare("SELECT id, username FROM users WHERE username = ? COLLATE NOCASE").get(username) as { id: number; username: string } | undefined;
  if (!profile) notFound();

  const today = new Date().toISOString().slice(0, 10);
  const collections = database.prepare(`
    SELECT DISTINCT collections.id
    FROM collections
    LEFT JOIN collection_members AS profile_members ON profile_members.collection_id = collections.id AND profile_members.user_id = ?
    LEFT JOIN collection_members AS viewer_members ON viewer_members.collection_id = collections.id AND viewer_members.user_id = ?
    WHERE (collections.owner_id = ? OR profile_members.user_id IS NOT NULL)
      AND (collections.visibility = 'public' OR collections.system_key = 'shared' OR collections.owner_id = ? OR viewer_members.user_id IS NOT NULL)
  `).all(profile.id, viewer?.id ?? null, profile.id, viewer?.id ?? null) as Array<{ id: number }>;
  for (const collection of collections) ensureCollectionDailyItems(database, collection.id, today);

  const entryRows = collections.length ? database.prepare(`
    SELECT collection_daily_items.collection_id AS collectionId, collections.name AS collectionName,
      collections.media_type AS mediaType, collection_items.id AS itemId, collection_items.title,
      collection_items.creator, collection_daily_items.day,
      collection_diary_status.status AS status,
      EXISTS (SELECT 1 FROM collection_ratings WHERE collection_ratings.item_id = collection_items.id AND collection_ratings.user_id = ?) AS reviewed
    FROM collection_daily_items
    JOIN collections ON collections.id = collection_daily_items.collection_id
    JOIN collection_items ON collection_items.id = collection_daily_items.item_id
    LEFT JOIN collection_diary_status ON collection_diary_status.user_id = ?
      AND collection_diary_status.collection_id = collection_daily_items.collection_id
      AND collection_diary_status.day = collection_daily_items.day
      AND collection_diary_status.item_id = collection_daily_items.item_id
    WHERE collection_daily_items.collection_id IN (${collections.map(() => "?").join(", ")})
      AND collection_daily_items.day <= ?
      AND collection_diary_status.status = 'done'
      AND EXISTS (SELECT 1 FROM collection_ratings WHERE collection_ratings.item_id = collection_items.id AND collection_ratings.user_id = ?)
    ORDER BY collection_daily_items.day DESC, collections.name COLLATE NOCASE
  `).all(profile.id, profile.id, ...collections.map((collection) => collection.id), today, profile.id) as DiaryEntry[] : [];
  const entries: DiaryEntry[] = entryRows.map((entry) => ({ ...entry }));

  return <main className="simple-page diary-page">
    <header className="simple-header"><Link href={`/profile/${encodeURIComponent(profile.username)}`}>Profile</Link><span>Diary</span></header>
    <div className="diary-title"><h1>{profile.username}&apos;s diary</h1><span>{entries.length.toLocaleString()}</span></div>
    {entries.length ? <DiaryChecklist initialEntries={entries} showDates editable={false} /> : <p className="diary-empty">No completed items yet.</p>}
  </main>;
}