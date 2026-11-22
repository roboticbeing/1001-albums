import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { getDatabase } from "@/lib/db";

export async function POST(_request: Request, context: { params: Promise<{ username: string }> }) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Sign in before sending a friend request." }, { status: 401 });

  const username = decodeURIComponent((await context.params).username);
  const database = getDatabase();
  const target = database.prepare("SELECT id FROM users WHERE username = ? COLLATE NOCASE").get(username) as { id: number } | undefined;
  if (!target) return NextResponse.json({ error: "That user could not be found." }, { status: 404 });
  if (target.id === user.id) return NextResponse.json({ error: "You cannot send yourself a friend request." }, { status: 400 });

  const firstUserId = Math.min(user.id, target.id);
  const secondUserId = Math.max(user.id, target.id);
  if (database.prepare("SELECT 1 FROM friendships WHERE user_id = ? AND friend_id = ?").get(firstUserId, secondUserId)) {
    return NextResponse.json({ error: "You are already friends." }, { status: 409 });
  }

  const incomingRequest = database.prepare("SELECT id FROM friend_requests WHERE requester_id = ? AND recipient_id = ? AND status = 'pending'").get(target.id, user.id);
  if (incomingRequest) return NextResponse.json({ error: "That user has already sent you a friend request. Review it in Settings." }, { status: 409 });

  const existingRequest = database.prepare("SELECT status FROM friend_requests WHERE requester_id = ? AND recipient_id = ?").get(user.id, target.id) as { status: string } | undefined;
  if (existingRequest?.status === "pending") return NextResponse.json({ ok: true, pending: true });
  database.prepare(`
    INSERT INTO friend_requests (requester_id, recipient_id, status) VALUES (?, ?, 'pending')
    ON CONFLICT(requester_id, recipient_id) DO UPDATE SET status = 'pending', created_at = CURRENT_TIMESTAMP, updated_at = CURRENT_TIMESTAMP
  `).run(user.id, target.id);
  return NextResponse.json({ ok: true, pending: true }, { status: 201 });
}