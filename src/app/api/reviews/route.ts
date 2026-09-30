import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { getDatabase } from "@/lib/db";

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Log in before adding a review." }, { status: 401 });

  const body = await request.json().catch(() => null);
  const albumId = body?.albumId;
  const score = typeof body?.score === "number" ? body.score : 0;
  const reviewBody = typeof body?.body === "string" ? body.body.trim() : "";
  if (albumId !== undefined && (!Number.isSafeInteger(albumId) || albumId < 1)) return NextResponse.json({ error: "Choose a valid album." }, { status: 400 });
  if (score < 1 || score > 5 || !Number.isInteger(score * 2)) return NextResponse.json({ error: "Choose a rating from 1 to 5 in half-star increments." }, { status: 400 });

  const database = getDatabase();
  const album = albumId === undefined
    ? database.prepare("SELECT id FROM albums ORDER BY id DESC LIMIT 1").get() as { id: number } | undefined
    : database.prepare("SELECT id FROM albums WHERE id = ?").get(albumId) as { id: number } | undefined;
  if (!album) return NextResponse.json({ error: "Add an album before reviewing it." }, { status: 400 });
  database.prepare(`INSERT INTO ratings (album_id, user_id, score) VALUES (?, ?, ?) ON CONFLICT(album_id, user_id) DO UPDATE SET score = excluded.score, updated_at = CURRENT_TIMESTAMP`).run(album.id, user.id, score);
  database.prepare(`INSERT INTO reviews (album_id, user_id, body) VALUES (?, ?, ?) ON CONFLICT(album_id, user_id) DO UPDATE SET body = excluded.body, updated_at = CURRENT_TIMESTAMP`).run(album.id, user.id, `${score}/5${reviewBody ? ` - ${reviewBody}` : ""}`);
  return NextResponse.json({ ok: true });
}
