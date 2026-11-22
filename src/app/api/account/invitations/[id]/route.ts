import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { getDatabase } from "@/lib/db";

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Sign in to respond to invitations." }, { status: 401 });

  const invitationId = Number((await context.params).id);
  if (!Number.isSafeInteger(invitationId) || invitationId < 1) return NextResponse.json({ error: "Choose a valid invitation." }, { status: 400 });
  const body = await request.json().catch(() => null);
  const action = body?.action;
  if (action !== "accept" && action !== "decline") return NextResponse.json({ error: "Choose whether to accept or decline." }, { status: 400 });

  const database = getDatabase();
  const invitation = database.prepare(`
    SELECT collection_invitations.id, collection_invitations.collection_id, collections.owner_id
    FROM collection_invitations
    JOIN collections ON collections.id = collection_invitations.collection_id
    WHERE collection_invitations.id = ? AND collection_invitations.invitee_id = ? AND collection_invitations.status = 'pending'
  `).get(invitationId, user.id) as { id: number; collection_id: number; owner_id: number | null } | undefined;
  if (!invitation) return NextResponse.json({ error: "That invitation is no longer pending." }, { status: 404 });

  if (action === "decline") {
    database.prepare("UPDATE collection_invitations SET status = 'declined', updated_at = CURRENT_TIMESTAMP WHERE id = ?").run(invitationId);
    return NextResponse.json({ ok: true, action });
  }

  database.prepare("INSERT OR IGNORE INTO collection_members (collection_id, user_id, role) VALUES (?, ?, 'member')").run(invitation.collection_id, user.id);
  const joined = database.prepare("SELECT changes() AS count").get() as { count: number };
  if (joined.count > 0 && invitation.owner_id !== user.id) {
    database.prepare("UPDATE collections SET is_group = 1 WHERE id = ?").run(invitation.collection_id);
  }
  database.prepare("UPDATE collection_invitations SET status = 'accepted', updated_at = CURRENT_TIMESTAMP WHERE id = ?").run(invitationId);
  return NextResponse.json({ ok: true, action });
}