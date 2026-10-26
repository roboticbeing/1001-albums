import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { getCollectionAccess } from "@/lib/collections";
import { getDatabase, getSharedCollectionId } from "@/lib/db";

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Log in before adding a review." }, { status: 401 });

  const body = await request.json().catch(() => null);
  const albumId = body?.albumId;
  const collectionId = body?.collectionId === undefined ? getSharedCollectionId() : body.collectionId;
  const score = typeof body?.score === "number" ? body.score : 0;
  const reviewBody = typeof body?.body === "string" ? body.body.trim() : "";
  if (albumId !== undefined && (!Number.isSafeInteger(albumId) || albumId < 1)) return NextResponse.json({ error: "Choose a valid album." }, { status: 400 });
  if (score < 1 || score > 5 || !Number.isInteger(score * 2)) return NextResponse.json({ error: "Choose a rating from 1 to 5 in half-star increments." }, { status: 400 });

  const database = getDatabase();
  if (!Number.isSafeInteger(collectionId) || collectionId < 1 || !Number.isSafeInteger(albumId) || albumId < 1) return NextResponse.json({ error: "Choose a valid album and collection." }, { status: 400 });
  const access = getCollectionAccess(collectionId, user.id);
  if (!access) return NextResponse.json({ error: "Collection not found." }, { status: 404 });
  if (!access.canReview) return NextResponse.json({ error: "You must be a collection member to review albums." }, { status: 403 });
  const item = database.prepare("SELECT id FROM collection_items WHERE id = ? AND collection_id = ?").get(albumId, collectionId) as { id: number } | undefined;
  if (!item) return NextResponse.json({ error: "Album not found in this collection." }, { status: 404 });
  database.prepare(`INSERT INTO collection_ratings (item_id, user_id, score) VALUES (?, ?, ?) ON CONFLICT(item_id, user_id) DO UPDATE SET score = excluded.score, updated_at = CURRENT_TIMESTAMP`).run(item.id, user.id, score);
  database.prepare(`INSERT INTO collection_reviews (item_id, user_id, body) VALUES (?, ?, ?) ON CONFLICT(item_id, user_id) DO UPDATE SET body = excluded.body, updated_at = CURRENT_TIMESTAMP`).run(item.id, user.id, `${score}/5${reviewBody ? ` - ${reviewBody}` : ""}`);
  database.prepare(`
    INSERT INTO collection_diary_status (user_id, collection_id, day, item_id, status)
    SELECT ?, collection_id, day, item_id, 'done'
    FROM collection_daily_items
    WHERE collection_id = ? AND item_id = ?
    ON CONFLICT(user_id, collection_id, day, item_id) DO UPDATE SET status = 'done', updated_at = CURRENT_TIMESTAMP
  `).run(user.id, collectionId, item.id);
  const rating = database.prepare("SELECT AVG(score) AS averageRating FROM collection_ratings WHERE item_id = ?").get(item.id) as { averageRating: number | null };
  return NextResponse.json({ ok: true, review: { author: user.username, body: reviewBody, score }, averageRating: rating.averageRating });
}
