import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { getCollectionAccess } from "@/lib/collections";
import { getDatabase } from "@/lib/db";

export async function PATCH(request: Request, context: { params: Promise<{ id: string; itemId: string }> }) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Log in before editing an album." }, { status: 401 });
  const params = await context.params;
  const collectionId = Number(params.id);
  const itemId = Number(params.itemId);
  if (!Number.isSafeInteger(collectionId) || collectionId < 1 || !Number.isSafeInteger(itemId) || itemId < 1) return NextResponse.json({ error: "Choose a valid album and collection." }, { status: 400 });
  const access = getCollectionAccess(collectionId, user.id);
  if (!access) return NextResponse.json({ error: "Collection not found." }, { status: 404 });
  if (!access.isOwner) return NextResponse.json({ error: "Only the collection owner can edit albums." }, { status: 403 });
  const body = await request.json().catch(() => null);
  const whyAdded = typeof body?.whyAdded === "string" ? body.whyAdded.trim() : null;
  if (whyAdded === null || whyAdded.length > 2000) return NextResponse.json({ error: "Enter a description of 2,000 characters or fewer." }, { status: 400 });
  const database = getDatabase();
  const item = database.prepare("SELECT id FROM collection_items WHERE id = ? AND collection_id = ?").get(itemId, collectionId);
  if (!item) return NextResponse.json({ error: "Album not found in this collection." }, { status: 404 });
  database.prepare("UPDATE collection_items SET why_added = ? WHERE id = ? AND collection_id = ?").run(whyAdded || null, itemId, collectionId);
  return NextResponse.json({ ok: true, whyAdded });
}

export async function DELETE(_request: Request, context: { params: Promise<{ id: string; itemId: string }> }) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Log in before removing an album." }, { status: 401 });
  const params = await context.params;
  const collectionId = Number(params.id);
  const itemId = Number(params.itemId);
  if (!Number.isSafeInteger(collectionId) || collectionId < 1 || !Number.isSafeInteger(itemId) || itemId < 1) return NextResponse.json({ error: "Choose a valid album and collection." }, { status: 400 });
  const access = getCollectionAccess(collectionId, user.id);
  if (!access) return NextResponse.json({ error: "Collection not found." }, { status: 404 });
  const database = getDatabase();
  const item = database.prepare("SELECT id, added_by FROM collection_items WHERE id = ? AND collection_id = ?").get(itemId, collectionId) as { id: number; added_by: number | null } | undefined;
  if (!item) return NextResponse.json({ error: "Album not found in this collection." }, { status: 404 });
  const canRemove = access.isOwner || (item.added_by === user.id && (access.isMember || access.collection.visibility === "public"));
  if (!canRemove) return NextResponse.json({ error: "You can only remove items you added." }, { status: 403 });
  database.prepare("DELETE FROM collection_items WHERE id = ? AND collection_id = ?").run(itemId, collectionId);
  return NextResponse.json({ ok: true });
}