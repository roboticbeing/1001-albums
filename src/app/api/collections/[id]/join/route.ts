import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { getCollectionAccess } from "@/lib/collections";
import { getDatabase } from "@/lib/db";

export async function POST(_request: Request, context: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Sign in to join this collection." }, { status: 401 });

  const collectionId = Number((await context.params).id);
  if (!Number.isSafeInteger(collectionId) || collectionId < 1) return NextResponse.json({ error: "Choose a valid collection." }, { status: 400 });
  const access = getCollectionAccess(collectionId, user.id);
  if (!access) return NextResponse.json({ error: "Collection not found." }, { status: 404 });
  if (!access.canJoin) return NextResponse.json({ error: "You are not allowed to join this collection." }, { status: 403 });

  const database = getDatabase();
  database.prepare("INSERT OR IGNORE INTO collection_members (collection_id, user_id, role) VALUES (?, ?, 'member')").run(collectionId, user.id);
  const joined = database.prepare("SELECT changes() AS count").get() as { count: number };
  if (joined.count > 0) database.prepare("UPDATE collections SET is_group = 1 WHERE id = ?").run(collectionId);
  return NextResponse.json({ ok: true });
}