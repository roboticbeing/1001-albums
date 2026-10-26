import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { getCollectionAccess } from "@/lib/collections";
import { getDatabase } from "@/lib/db";
import { getLocalDateKey } from "@/lib/date";

export async function PATCH(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Sign in to update your diary." }, { status: 401 });

  const body = await request.json().catch(() => null);
  const collectionId = Number(body?.collectionId);
  const itemId = Number(body?.itemId);
  const day = typeof body?.day === "string" ? body.day : "";
  const status = body?.status;
  const date = /^\d{4}-\d{2}-\d{2}$/.test(day) ? new Date(`${day}T00:00:00Z`) : null;
  if (!Number.isSafeInteger(collectionId) || collectionId < 1 || !Number.isSafeInteger(itemId) || itemId < 1) {
    return NextResponse.json({ error: "Invalid diary item." }, { status: 400 });
  }
  if (!date || Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== day || day > getLocalDateKey()) {
    return NextResponse.json({ error: "Choose a scheduled day that has already started." }, { status: 400 });
  }
  if (status !== "done" && status !== "unfinished") return NextResponse.json({ error: "Choose done or unfinished." }, { status: 400 });

  const access = getCollectionAccess(collectionId, user.id);
  if (!access || (!access.isOwner && !access.isMember)) return NextResponse.json({ error: "You cannot update this collection's diary." }, { status: 403 });

  const database = getDatabase();
  const scheduledItem = database.prepare("SELECT 1 FROM collection_daily_items WHERE collection_id = ? AND day = ? AND item_id = ?").get(collectionId, day, itemId);
  if (!scheduledItem) return NextResponse.json({ error: "That item was not scheduled for this day." }, { status: 404 });
  if (status === "done") {
    const review = database.prepare("SELECT 1 FROM collection_ratings WHERE item_id = ? AND user_id = ?").get(itemId, user.id);
    if (!review) return NextResponse.json({ error: "Review this item before marking it done." }, { status: 409 });
  }

  database.prepare(`
    INSERT INTO collection_diary_status (user_id, collection_id, day, item_id, status)
    VALUES (?, ?, ?, ?, ?)
    ON CONFLICT(user_id, collection_id, day, item_id) DO UPDATE SET status = excluded.status, updated_at = CURRENT_TIMESTAMP
  `).run(user.id, collectionId, day, itemId, status);

  return NextResponse.json({ ok: true, status });
}