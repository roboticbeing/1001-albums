import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { getCollectionAccess } from "@/lib/collections";
import { getDatabase } from "@/lib/db";

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Log in before inviting a member." }, { status: 401 });
  const collectionId = Number((await context.params).id);
  if (!Number.isSafeInteger(collectionId) || collectionId < 1) return NextResponse.json({ error: "Choose a valid collection." }, { status: 400 });
  const access = getCollectionAccess(collectionId, user.id);
  if (!access) return NextResponse.json({ error: "Collection not found." }, { status: 404 });
  if (!access.isOwner || access.collection.visibility !== "group") return NextResponse.json({ error: "Only the owner of a group collection can invite members." }, { status: 403 });

  const body = await request.json().catch(() => null);
  const username = typeof body?.username === "string" ? body.username.trim() : "";
  if (!username) return NextResponse.json({ error: "Enter a username." }, { status: 400 });
  const database = getDatabase();
  const member = database.prepare("SELECT id FROM users WHERE username = ? COLLATE NOCASE").get(username) as { id: number } | undefined;
  if (!member) return NextResponse.json({ error: "No user has that username." }, { status: 404 });
  database.prepare("INSERT OR IGNORE INTO collection_members (collection_id, user_id, role) VALUES (?, ?, 'member')").run(collectionId, member.id);
  return NextResponse.json({ ok: true });
}