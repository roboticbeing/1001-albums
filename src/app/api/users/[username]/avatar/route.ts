import { getDatabase } from "@/lib/db";

export async function GET(_request: Request, context: { params: Promise<{ username: string }> }) {
  const { username } = await context.params;
  const user = getDatabase().prepare("SELECT avatar_data, avatar_content_type FROM users WHERE username = ? COLLATE NOCASE").get(username) as { avatar_data: Uint8Array | null; avatar_content_type: string | null } | undefined;
  if (!user?.avatar_data || !user.avatar_content_type) return new Response(null, { status: 404 });
  return new Response(new Uint8Array(user.avatar_data), {
    headers: {
      "Content-Type": user.avatar_content_type,
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}