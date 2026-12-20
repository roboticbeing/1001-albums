import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { createSession, hashPassword, sessionCookieName } from "@/lib/auth";
import { getDatabase, getSharedCollectionId, getSharedSongsCollectionId } from "@/lib/db";

export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  const username = typeof body?.username === "string" ? body.username.trim().toLowerCase() : "";
  const password = typeof body?.password === "string" ? body.password : "";

  if (!/^[a-z0-9_]{3,24}$/.test(username)) {
    return NextResponse.json({ error: "Username must be 3-24 letters, numbers, or underscores." }, { status: 400 });
  }
  if (password.length < 8) {
    return NextResponse.json({ error: "Password must be at least 8 characters." }, { status: 400 });
  }

  try {
    const database = getDatabase();
    const result = database
      .prepare("INSERT INTO users (username, display_name, password_hash, username_confirmed) VALUES (?, ?, ?, 0)")
      .run(username, username, hashPassword(password));
    const userId = Number(result.lastInsertRowid);
    database.prepare("INSERT OR IGNORE INTO collection_members (collection_id, user_id, role) VALUES (?, ?, 'member')").run(getSharedCollectionId(), userId);
    database.prepare("INSERT OR IGNORE INTO collection_members (collection_id, user_id, role) VALUES (?, ?, 'member')").run(getSharedSongsCollectionId(), userId);
    const session = createSession(userId);
    (await cookies()).set(sessionCookieName, session.token, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      maxAge: 60 * 60 * 24 * 30,
      path: "/",
    });
    return NextResponse.json({ username });
  } catch {
    return NextResponse.json({ error: "That username is already taken." }, { status: 409 });
  }
}
