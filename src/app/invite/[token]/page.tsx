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
    SELECT collections.id, collections.name, collections.media_type, collections.visibility, collections.join_rule, collections.owner_id
    FROM collection_invite_links
    JOIN collections ON collections.id = collection_invite_links.collection_id
    WHERE collection_invite_links.token_hash = ?
  `).get(tokenHash) as { id: number; name: string; media_type: string; visibility: "private" | "public"; join_rule: "none" | "anyone" | "friends" | "invite_only"; owner_id: number | null } | undefined;
  if (!collection) notFound();

  const user = await getCurrentUser();
  const isMember = user ? Boolean(database.prepare("SELECT 1 FROM collection_members WHERE collection_id = ? AND user_id = ?").get(collection.id, user.id)) : false;
  const friendshipIds = user && collection.owner_id !== null ? [Math.min(user.id, collection.owner_id), Math.max(user.id, collection.owner_id)] : null;
  const isFriend = friendshipIds ? Boolean(database.prepare("SELECT 1 FROM friendships WHERE user_id = ? AND friend_id = ?").get(...friendshipIds)) : false;
  const canJoinFromLink = collection.join_rule === "anyone" || (collection.join_rule === "friends" && isFriend);
  const returnTo = `/invite/${token}`;
  const loginHref = `/login?returnTo=${encodeURIComponent(returnTo)}`;
  const signupHref = `/login?mode=signup&returnTo=${encodeURIComponent(returnTo)}`;
  const mediaType = collection.media_type === "book" ? "book" : collection.media_type === "song" ? "listening" : "album";

  return (
    <main className="simple-page auth-page">
      <header className="simple-header"><Link href="/">Home</Link><span>Collection invite</span></header>
      <section className="auth-content">
        <p className="section-label">COLLECTION INVITE</p>
        <h1>Join {collection.name}</h1>
        <p className="simple-copy">You’ve been invited to join this {mediaType} collection.</p>
        {isMember ? <Link className="auth-provider" href={`/collections/${collection.id}`}>Open collection</Link> : collection.join_rule === "none" ? <p className="simple-copy">This collection is not accepting new members.</p> : collection.join_rule === "invite_only" ? <p className="simple-copy">This collection accepts named invitations only. Ask the owner to invite your username.</p> : !user ? <div className="auth-providers">
          <Link className="auth-provider" href={loginHref}>Sign in to join</Link>
          <Link className="auth-provider" href={signupHref}>Create an account</Link>
        </div> : !canJoinFromLink ? <p className="simple-copy">This collection is open to friends only.</p> : <form className="auth-form" action={`/api/collection-invites/${token}`} method="post">
          <button type="submit">Join collection <span aria-hidden="true">→</span></button>
        </form>}
      </section>
    </main>
  );
}