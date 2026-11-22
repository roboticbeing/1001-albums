import { createHash } from "node:crypto";
import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { getDatabase } from "@/lib/db";

export async function POST(request: Request, context: { params: Promise<{ token: string }> }) {
  const { token } = await context.params;
  if (!/^[A-Za-z0-9_-]{43}$/.test(token)) return NextResponse.json({ error: "This invite link is invalid." }, { status: 404 });

  const returnTo = `/invite/${token}`;
  const user = await getCurrentUser();
  if (!user) return NextResponse.redirect(new URL(`/login?returnTo=${encodeURIComponent(returnTo)}`, request.url), 303);

  const database = getDatabase();
  const tokenHash = createHash("sha256").update(token).digest("hex");
  const collection = database.prepare(`
    SELECT collections.id, collections.owner_id, collections.join_rule
    FROM collection_invite_links
    JOIN collections ON collections.id = collection_invite_links.collection_id
    WHERE collection_invite_links.token_hash = ?
  `).get(tokenHash) as { id: number; owner_id: number | null; join_rule: "none" | "anyone" | "friends" | "invite_only" } | undefined;
  if (!collection) return NextResponse.json({ error: "This invite link is no longer valid." }, { status: 404 });
  if (collection.join_rule === "none") return NextResponse.json({ error: "This collection is not accepting new members." }, { status: 403 });
  if (collection.join_rule === "invite_only") return NextResponse.json({ error: "This collection uses named invitations instead of invite links." }, { status: 403 });
  if (collection.join_rule === "friends" && collection.owner_id !== null) {
    const firstUserId = Math.min(user.id, collection.owner_id);
    const secondUserId = Math.max(user.id, collection.owner_id);
    if (!database.prepare("SELECT 1 FROM friendships WHERE user_id = ? AND friend_id = ?").get(firstUserId, secondUserId)) {
      return NextResponse.json({ error: "This collection only accepts friends." }, { status: 403 });
    }
  }

  database.prepare("INSERT OR IGNORE INTO collection_members (collection_id, user_id, role) VALUES (?, ?, 'member')").run(collection.id, user.id);
  const joined = database.prepare("SELECT changes() AS count").get() as { count: number };
  if (joined.count > 0 && collection.owner_id !== user.id) {
    database.prepare("UPDATE collections SET is_group = 1 WHERE id = ?").run(collection.id);
  }
  return NextResponse.redirect(new URL(`/collections/${collection.id}`, request.url), 303);
}