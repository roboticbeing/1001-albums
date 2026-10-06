import { getCurrentUser } from "@/lib/auth";
import { getCollectionAccess } from "@/lib/collections";
import { getDatabase } from "@/lib/db";

export async function GET(_request: Request, context: { params: Promise<{ id: string; itemId: string }> }) {
  const { id, itemId } = await context.params;
  const collectionId = Number(id);
  const item = Number(itemId);
  if (!Number.isSafeInteger(collectionId) || collectionId < 1 || !Number.isSafeInteger(item) || item < 1) return new Response(null, { status: 404 });

  const access = getCollectionAccess(collectionId, (await getCurrentUser())?.id);
  if (!access) return new Response(null, { status: 404 });
  const cover = getDatabase().prepare(`
    SELECT cover_data, cover_content_type FROM collection_items WHERE id = ? AND collection_id = ?
  `).get(item, collectionId) as { cover_data: Uint8Array | null; cover_content_type: string | null } | undefined;
  if (!cover?.cover_data || !cover.cover_content_type) return new Response(null, { status: 404 });

  return new Response(new Uint8Array(cover.cover_data), {
    headers: {
      "Content-Type": cover.cover_content_type,
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}