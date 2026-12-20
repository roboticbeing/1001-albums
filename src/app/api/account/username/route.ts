import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { getDatabase, getSharedCollectionId, getSharedSongsCollectionId } from "@/lib/db";

export async function PATCH(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Sign in before choosing a username." }, { status: 401 });
  if (user.username_confirmed) return NextResponse.json({ error: "Your username is already set." }, { status: 400 });

  const body = await request.json().catch(() => null);
  const username = typeof body?.username === "string" ? body.username.trim().toLowerCase() : "";
  const displayName = typeof body?.displayName === "string" ? body.displayName.trim().slice(0, 50) : "";
  if (!displayName) return NextResponse.json({ error: "Display name is required." }, { status: 400 });
  if (!/^[a-z0-9_]{3,24}$/.test(username)) return NextResponse.json({ error: "Username must be 3-24 letters, numbers, or underscores." }, { status: 400 });

  const database = getDatabase();
  const existing = database.prepare("SELECT id FROM users WHERE username = ? COLLATE NOCASE AND id <> ?").get(username, user.id);
  if (existing) return NextResponse.json({ error: "That username is already taken." }, { status: 409 });
  database.prepare("UPDATE users SET username = ?, display_name = ?, username_confirmed = 1 WHERE id = ?").run(username, displayName, user.id);
  database.prepare("INSERT OR IGNORE INTO collection_members (collection_id, user_id, role) VALUES (?, ?, 'member')").run(getSharedCollectionId(), user.id);
  database.prepare("INSERT OR IGNORE INTO collection_members (collection_id, user_id, role) VALUES (?, ?, 'member')").run(getSharedSongsCollectionId(), user.id);
  return NextResponse.json({ ok: true, username });
}