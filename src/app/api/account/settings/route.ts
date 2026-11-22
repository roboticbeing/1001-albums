import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { getDatabase } from "@/lib/db";

export async function PATCH(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Sign in to update your settings." }, { status: 401 });

  const body = await request.json().catch(() => null);
  const policy = body?.collectionInvitePolicy;
  if (policy !== "all" && policy !== "friends" && policy !== "none") return NextResponse.json({ error: "Choose who can send you collection invitations." }, { status: 400 });

  getDatabase().prepare(`
    INSERT INTO settings (user_id, collection_invite_policy) VALUES (?, ?)
    ON CONFLICT(user_id) DO UPDATE SET collection_invite_policy = excluded.collection_invite_policy
  `).run(user.id, policy);
  return NextResponse.json({ ok: true });
}