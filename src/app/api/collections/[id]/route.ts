import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { getCollectionAccess } from "@/lib/collections";
import { getDatabase } from "@/lib/db";

async function getOwnedCollection(id: string) {
  const user = await getCurrentUser();
  if (!user) return { response: NextResponse.json({ error: "Log in before managing a collection." }, { status: 401 }) };
  const collectionId = Number(id);
  if (!Number.isSafeInteger(collectionId) || collectionId < 1) return { response: NextResponse.json({ error: "Choose a valid collection." }, { status: 400 }) };
  const access = getCollectionAccess(collectionId, user.id);
  if (!access) return { response: NextResponse.json({ error: "Collection not found." }, { status: 404 }) };
  if (!access.isOwner || access.collection.system_key) return { response: NextResponse.json({ error: "Only the collection owner can manage this collection." }, { status: 403 }) };
  return { user, collectionId };
}

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  const owned = await getOwnedCollection(id);
  if ("response" in owned) return owned.response;

  const body = await request.json().catch(() => null);
  const name = typeof body?.name === "string" ? body.name.trim() : "";
  const visibility = body?.visibility;
  const joinRule = body?.joinRule;
  if (name.length < 2 || name.length > 80) return NextResponse.json({ error: "Collection names must be 2 to 80 characters." }, { status: 400 });
  if (visibility !== "public" && visibility !== "private") return NextResponse.json({ error: "Choose public or private visibility." }, { status: 400 });
  if (joinRule !== "none" && joinRule !== "anyone" && joinRule !== "friends" && joinRule !== "invite_only") return NextResponse.json({ error: "Choose who can join this collection." }, { status: 400 });

  getDatabase().prepare("UPDATE collections SET name = ?, visibility = ?, join_rule = ? WHERE id = ?").run(name, visibility, joinRule, owned.collectionId);
  return NextResponse.json({ ok: true, name, visibility, joinRule });
}

export async function DELETE(_request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  const owned = await getOwnedCollection(id);
  if ("response" in owned) return owned.response;

  getDatabase().prepare("DELETE FROM collections WHERE id = ?").run(owned.collectionId);
  return NextResponse.json({ ok: true });
}