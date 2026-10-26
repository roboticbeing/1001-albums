import { createHash } from "node:crypto";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { getDatabase } from "@/lib/db";

export default async function CollectionInvitePage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  if (!/^[A-Za-z0-9_-]{43}$/.test(token)) notFound();

  const database = getDatabase();
  const tokenHash = createHash("sha256").update(token).digest("hex");
  const collection = database.prepare(`
    SELECT collections.id, collections.name, collections.media_type
    FROM collection_invite_links
    JOIN collections ON collections.id = collection_invite_links.collection_id
    WHERE collection_invite_links.token_hash = ? AND collections.visibility = 'group'
  `).get(tokenHash) as { id: number; name: string; media_type: string } | undefined;
  if (!collection) notFound();

  const user = await getCurrentUser();
  const isMember = user ? Boolean(database.prepare("SELECT 1 FROM collection_members WHERE collection_id = ? AND user_id = ?").get(collection.id, user.id)) : false;
  const returnTo = `/invite/${token}`;
  const loginHref = `/login?returnTo=${encodeURIComponent(returnTo)}`;
  const signupHref = `/login?mode=signup&returnTo=${encodeURIComponent(returnTo)}`;
  const mediaType = collection.media_type === "book" ? "book" : collection.media_type === "song" ? "listening" : "album";

  return (
    <main className="simple-page auth-page">
      <header className="simple-header"><Link href="/">Home</Link><span>Collection invite</span></header>
      <section className="auth-content">
        <p className="section-label">GROUP COLLECTION</p>
        <h1>Join {collection.name}</h1>
        <p className="simple-copy">You’ve been invited to join this {mediaType} collection. Anyone with this invite link can join.</p>
        {!user ? <div className="auth-providers">
          <Link className="auth-provider" href={loginHref}>Sign in to join</Link>
          <Link className="auth-provider" href={signupHref}>Create an account</Link>
        </div> : isMember ? <Link className="auth-provider" href={`/collections/${collection.id}`}>Open collection</Link> : <form className="auth-form" action={`/api/collection-invites/${token}`} method="post">
          <button type="submit">Join collection <span aria-hidden="true">→</span></button>
        </form>}
      </section>
    </main>
  );
}