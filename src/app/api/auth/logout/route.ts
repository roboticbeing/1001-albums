import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { deleteSession, sessionCookieName } from "@/lib/auth";

export async function POST() {
  const cookieStore = await cookies();
  const token = cookieStore.get(sessionCookieName)?.value;
  if (token) deleteSession(token);
  cookieStore.delete(sessionCookieName);
  return NextResponse.json({ ok: true });
}
