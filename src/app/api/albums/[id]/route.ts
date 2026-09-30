import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { getDatabase } from "@/lib/db";

export async function DELETE(_request: Request, context: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Log in before deleting an album." }, { status: 401 });

  const { id } = await context.params;
  const albumId = Number(id);
  if (!Number.isInteger(albumId)) return NextResponse.json({ error: "Invalid album." }, { status: 400 });

  const database = getDatabase();
  const album = database.prepare("SELECT added_by FROM albums WHERE id = ?").get(albumId) as { added_by: number | null } | undefined;
  if (!album) return NextResponse.json({ error: "Album not found." }, { status: 404 });
  if (album.added_by !== user.id) return NextResponse.json({ error: "You can only delete albums you added." }, { status: 403 });

  database.prepare("DELETE FROM albums WHERE id = ? AND added_by = ?").run(albumId, user.id);
  return NextResponse.json({ ok: true });
}
