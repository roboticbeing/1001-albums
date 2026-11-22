import { createHash, randomBytes } from "node:crypto";
import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { getCollectionAccess } from "@/lib/collections";
import { getDatabase } from "@/lib/db";

export async function POST(_request: Request, context: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Log in before creating an invite link." }, { status: 401 });

  const collectionId = Number((await context.params).id);
  if (!Number.isSafeInteger(collectionId) || collectionId < 1) return NextResponse.json({ error: "Choose a valid collection." }, { status: 400 });
  const access = getCollectionAccess(collectionId, user.id);
  if (!access) return NextResponse.json({ error: "Collection not found." }, { status: 404 });
  if (!access.isOwner || access.collection.system_key) return NextResponse.json({ error: "Only the owner of a collection can create invite links." }, { status: 403 });
  if (access.collection.join_rule === "none") return NextResponse.json({ error: "This collection is not accepting new members." }, { status: 403 });
  if (access.collection.join_rule === "invite_only") return NextResponse.json({ error: "This collection uses named invitations instead of invite links." }, { status: 403 });

  const token = randomBytes(32).toString("base64url");
  const tokenHash = createHash("sha256").update(token).digest("hex");
  const database = getDatabase();
  database.prepare("INSERT INTO collection_invite_links (token_hash, collection_id, created_by) VALUES (?, ?, ?)").run(tokenHash, collectionId, user.id);
  return NextResponse.json({ path: `/invite/${token}` });
}