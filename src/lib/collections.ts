import { getDatabase } from "@/lib/db";
import { getLocalDateKey } from "@/lib/date";
import type { DatabaseSync } from "node:sqlite";

export type Collection = {
  id: number;
  name: string;
  media_type: string;
  visibility: "private" | "public";
  is_group: number;
  join_rule: "none" | "anyone" | "friends" | "invite_only";
  owner_id: number | null;
  system_key: string | null;
};

export function getCollectionAccess(collectionId: number, userId?: number) {
  const database = getDatabase();
  const collection = database.prepare("SELECT id, name, media_type, visibility, is_group, join_rule, owner_id, system_key FROM collections WHERE id = ?").get(collectionId) as Collection | undefined;
  if (!collection) return null;

  const membership = userId === undefined ? undefined : database.prepare("SELECT role FROM collection_members WHERE collection_id = ? AND user_id = ?").get(collectionId, userId) as { role: "owner" | "member" } | undefined;
  const isOwner = collection.owner_id === userId || membership?.role === "owner";
  const isMember = membership !== undefined;
  const canView = collection.visibility === "public" || isOwner || (collection.is_group === 1 && isMember) || collection.system_key === "shared" || collection.system_key === "shared_songs";
  if (!canView) return null;
  const friendIds = userId === undefined || collection.owner_id === null ? null : [Math.min(userId, collection.owner_id), Math.max(userId, collection.owner_id)];
  const isFriend = friendIds ? Boolean(database.prepare("SELECT 1 FROM friendships WHERE user_id = ? AND friend_id = ?").get(...friendIds)) : false;

  return {
    collection,
    isOwner,
    isMember,
    canReview: isOwner || (collection.is_group === 1 && isMember),
    canJoin: userId !== undefined && !isOwner && !isMember && collection.visibility === "public" && (collection.join_rule === "anyone" || (collection.join_rule === "friends" && isFriend)),
    canAddItems: isOwner || (collection.is_group === 1 && isMember),
  };
}

export function ensureCollectionDailyItems(database: DatabaseSync, collectionId: number, today = getLocalDateKey()) {
  const firstDay = (database.prepare("SELECT MIN(day) AS day FROM collection_daily_items WHERE collection_id = ?").get(collectionId) as { day: string | null }).day;
  if (!firstDay) {
    const item = database.prepare("SELECT id FROM collection_items WHERE collection_id = ? ORDER BY created_at, id LIMIT 1").get(collectionId) as { id: number } | undefined;
    if (item) database.prepare("INSERT INTO collection_daily_items (collection_id, day, item_id) VALUES (?, ?, ?)").run(collectionId, today, item.id);
    return;
  }

  const endDate = new Date(`${today}T00:00:00Z`);
  for (let date = new Date(`${firstDay}T00:00:00Z`); date <= endDate; date.setUTCDate(date.getUTCDate() + 1)) {
    const day = date.toISOString().slice(0, 10);
    const exists = database.prepare("SELECT 1 FROM collection_daily_items WHERE collection_id = ? AND day = ?").get(collectionId, day);
    if (exists) continue;
    const item = database.prepare(`
      SELECT collection_items.id FROM collection_items
      WHERE collection_items.collection_id = ?
        AND NOT EXISTS (
          SELECT 1 FROM collection_daily_items
          WHERE collection_daily_items.collection_id = ? AND collection_daily_items.item_id = collection_items.id
        )
      ORDER BY collection_items.created_at, collection_items.id LIMIT 1
    `).get(collectionId, collectionId) as { id: number } | undefined;
    if (!item) return;
    database.prepare("INSERT INTO collection_daily_items (collection_id, day, item_id) VALUES (?, ?, ?)").run(collectionId, day, item.id);
  }
}

