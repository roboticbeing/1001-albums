import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { getDatabase } from "@/lib/db";

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Log in before creating a collection." }, { status: 401 });

  const body = await request.json().catch(() => null);
  const name = typeof body?.name === "string" ? body.name.trim() : "";
  const mediaType = body?.mediaType;
  if (name.length < 2 || name.length > 80) return NextResponse.json({ error: "Collection names must be 2 to 80 characters." }, { status: 400 });
  if (mediaType !== "album" && mediaType !== "book" && mediaType !== "song") return NextResponse.json({ error: "Choose albums, books, or songs for this collection." }, { status: 400 });

  const database = getDatabase();
  const visibility = "public";
  const result = database.prepare("INSERT INTO collections (name, media_type, visibility, join_rule, owner_id) VALUES (?, ?, ?, 'invite_only', ?)").run(name, mediaType, visibility, user.id);
  const collectionId = Number(result.lastInsertRowid);
  database.prepare("INSERT INTO collection_members (collection_id, user_id, role) VALUES (?, ?, 'owner')").run(collectionId, user.id);
  return NextResponse.json({ collection: { id: collectionId, name, mediaType, visibility } }, { status: 201 });
}