import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { createSession, getUserWithPassword, sessionCookieName, verifyPassword } from "@/lib/auth";

export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  const username = typeof body?.username === "string" ? body.username.trim().toLowerCase() : "";
  const password = typeof body?.password === "string" ? body.password : "";
  const user = getUserWithPassword(username);

  if (!user || !verifyPassword(password, user.password_hash)) {
    return NextResponse.json({ error: "Incorrect username or password." }, { status: 401 });
  }

  const session = createSession(user.id);
  (await cookies()).set(sessionCookieName, session.token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    maxAge: 60 * 60 * 24 * 30,
    path: "/",
  });
  return NextResponse.json({ username: user.username });
}
