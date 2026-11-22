import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { getDatabase } from "@/lib/db";

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Sign in to respond to friend requests." }, { status: 401 });

  const requestId = Number((await context.params).id);
  if (!Number.isSafeInteger(requestId) || requestId < 1) return NextResponse.json({ error: "Choose a valid friend request." }, { status: 400 });
  const body = await request.json().catch(() => null);
  const action = body?.action;
  if (action !== "accept" && action !== "decline") return NextResponse.json({ error: "Choose whether to accept or decline." }, { status: 400 });

  const database = getDatabase();
  const friendRequest = database.prepare("SELECT requester_id FROM friend_requests WHERE id = ? AND recipient_id = ? AND status = 'pending'").get(requestId, user.id) as { requester_id: number } | undefined;
  if (!friendRequest) return NextResponse.json({ error: "That friend request is no longer pending." }, { status: 404 });

  if (action === "decline") {
    database.prepare("UPDATE friend_requests SET status = 'declined', updated_at = CURRENT_TIMESTAMP WHERE id = ?").run(requestId);
    return NextResponse.json({ ok: true, action });
  }

  const firstUserId = Math.min(user.id, friendRequest.requester_id);
  const secondUserId = Math.max(user.id, friendRequest.requester_id);
  database.prepare("INSERT OR IGNORE INTO friendships (user_id, friend_id) VALUES (?, ?)").run(firstUserId, secondUserId);
  database.prepare("UPDATE friend_requests SET status = 'accepted', updated_at = CURRENT_TIMESTAMP WHERE id = ?").run(requestId);
  return NextResponse.json({ ok: true, action });
}