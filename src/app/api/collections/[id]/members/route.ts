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
  if (!access.isOwner || access.collection.system_key) return NextResponse.json({ error: "Only the owner of a collection can invite members." }, { status: 403 });
  if (access.collection.join_rule === "none") return NextResponse.json({ error: "This collection is not accepting new members." }, { status: 403 });

  const body = await request.json().catch(() => null);
  const username = typeof body?.username === "string" ? body.username.trim() : "";
  if (!username) return NextResponse.json({ error: "Enter a username." }, { status: 400 });
  const database = getDatabase();
  const member = database.prepare("SELECT id FROM users WHERE username = ? COLLATE NOCASE").get(username) as { id: number } | undefined;
  if (!member) return NextResponse.json({ error: "No user has that username." }, { status: 404 });
  if (member.id === user.id) return NextResponse.json({ error: "You cannot invite yourself." }, { status: 400 });
  if (access.collection.join_rule === "friends") {
    const firstUserId = Math.min(user.id, member.id);
    const secondUserId = Math.max(user.id, member.id);
    if (!database.prepare("SELECT 1 FROM friendships WHERE user_id = ? AND friend_id = ?").get(firstUserId, secondUserId)) {
      return NextResponse.json({ error: "This collection only accepts friends." }, { status: 403 });
    }
  }
  if (database.prepare("SELECT 1 FROM collection_members WHERE collection_id = ? AND user_id = ?").get(collectionId, member.id)) {
    return NextResponse.json({ error: "That user is already a member." }, { status: 409 });
  }
  const preferences = database.prepare("SELECT collection_invite_policy FROM settings WHERE user_id = ?").get(member.id) as { collection_invite_policy: "all" | "friends" | "none" } | undefined;
  const policy = preferences?.collection_invite_policy ?? "all";
  if (policy === "none") return NextResponse.json({ error: "That user is not accepting collection invitation requests." }, { status: 403 });
  if (policy === "friends") {
    const firstUserId = Math.min(user.id, member.id);
    const secondUserId = Math.max(user.id, member.id);
    const friendship = database.prepare("SELECT 1 FROM friendships WHERE user_id = ? AND friend_id = ?").get(firstUserId, secondUserId);
    if (!friendship) return NextResponse.json({ error: "That user only accepts collection invitations from friends." }, { status: 403 });
  }
  const existingInvitation = database.prepare("SELECT status FROM collection_invitations WHERE collection_id = ? AND invitee_id = ?").get(collectionId, member.id) as { status: string } | undefined;
  if (existingInvitation?.status === "pending") return NextResponse.json({ error: "An invitation request is already pending." }, { status: 409 });
  database.prepare(`
    INSERT INTO collection_invitations (collection_id, inviter_id, invitee_id, status)
    VALUES (?, ?, ?, 'pending')
    ON CONFLICT(collection_id, invitee_id) DO UPDATE SET
      inviter_id = excluded.inviter_id, status = 'pending', created_at = CURRENT_TIMESTAMP, updated_at = CURRENT_TIMESTAMP
  `).run(collectionId, user.id, member.id);
  return NextResponse.json({ ok: true });
}