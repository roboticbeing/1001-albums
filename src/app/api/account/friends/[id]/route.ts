import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { getDatabase } from "@/lib/db";

export async function DELETE(_request: Request, context: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Sign in to manage your friends." }, { status: 401 });

  const friendId = Number((await context.params).id);
  if (!Number.isSafeInteger(friendId) || friendId < 1 || friendId === user.id) return NextResponse.json({ error: "Choose a valid friend." }, { status: 400 });
  const firstUserId = Math.min(user.id, friendId);
  const secondUserId = Math.max(user.id, friendId);
  getDatabase().prepare("DELETE FROM friendships WHERE user_id = ? AND friend_id = ?").run(firstUserId, secondUserId);
  return NextResponse.json({ ok: true });
}