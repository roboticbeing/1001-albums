import { getCurrentUser } from "@/lib/auth";
import { getCollectionAccess } from "@/lib/collections";
import { getDatabase } from "@/lib/db";

const maximumRemoteCoverSize = 5 * 1024 * 1024;

export async function GET(_request: Request, context: { params: Promise<{ id: string; itemId: string }> }) {
  const { id, itemId } = await context.params;
  const collectionId = Number(id);
  const item = Number(itemId);
  if (!Number.isSafeInteger(collectionId) || collectionId < 1 || !Number.isSafeInteger(item) || item < 1) return new Response(null, { status: 404 });

  const access = getCollectionAccess(collectionId, (await getCurrentUser())?.id);
  if (!access) return new Response(null, { status: 404 });
  const cover = getDatabase().prepare(`
    SELECT cover_data, cover_content_type, cover_url FROM collection_items WHERE id = ? AND collection_id = ?
  `).get(item, collectionId) as { cover_data: Uint8Array | null; cover_content_type: string | null; cover_url: string | null } | undefined;
  if (!cover) return new Response(null, { status: 404 });

  if (cover.cover_data && cover.cover_content_type) {
    return new Response(new Uint8Array(cover.cover_data), {
      headers: {
        "Content-Type": cover.cover_content_type,
        "Cache-Control": "no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  }

  if (!cover.cover_url) return new Response(null, { status: 404 });
  let coverUrl: URL;
  try {
    coverUrl = new URL(cover.cover_url);
  } catch {
    return new Response(null, { status: 404 });
  }
  const trustedHost = coverUrl.hostname === "assets.hardcover.app"
    || coverUrl.hostname === "i.scdn.co"
    || coverUrl.hostname.endsWith(".scdn.co");
  if (coverUrl.protocol !== "https:" || !trustedHost) return new Response(null, { status: 404 });

  try {
    const response = await fetch(coverUrl, { redirect: "error", cache: "force-cache" });
    const contentType = response.headers.get("content-type")?.split(";")[0].trim() ?? "";
    if (!response.ok || !contentType.startsWith("image/")) return new Response(null, { status: 404 });
    const contentLength = Number(response.headers.get("content-length"));
    if (Number.isFinite(contentLength) && contentLength > maximumRemoteCoverSize) return new Response(null, { status: 413 });
    const data = await response.arrayBuffer();
    if (data.byteLength > maximumRemoteCoverSize) return new Response(null, { status: 413 });

    return new Response(data, {
      headers: {
        "Content-Type": contentType,
        "Cache-Control": "private, max-age=3600",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch {
    return new Response(null, { status: 502 });
  }
}