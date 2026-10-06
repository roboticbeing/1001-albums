import Link from "next/link";
import { notFound } from "next/navigation";
import { CreateCollectionForm } from "@/components/create-collection-form";
import { ProfilePictureForm } from "@/components/profile-picture-form";
import { getCurrentUser } from "@/lib/auth";
import { getDatabase } from "@/lib/db";

export default async function UserProfilePage({ params }: { params: Promise<{ username: string }> }) {
  const { username } = await params;
  const viewer = await getCurrentUser();
  const database = getDatabase();
  const profile = database.prepare("SELECT id, username, avatar_content_type FROM users WHERE username = ? COLLATE NOCASE").get(username) as { id: number; username: string; avatar_content_type: string | null } | undefined;
  if (!profile) notFound();

  const collections = database.prepare(`
    SELECT DISTINCT collections.id, collections.name, collections.media_type, collections.visibility,
      users.username AS owner_username, COALESCE(users.username, 'Shared') AS owner_name,
      (SELECT COUNT(*) FROM collection_items WHERE collection_items.collection_id = collections.id) AS item_count,
      (SELECT cover_url FROM collection_items WHERE collection_items.collection_id = collections.id AND cover_url IS NOT NULL ORDER BY created_at DESC, id DESC LIMIT 1) AS latest_cover
    FROM collections
    LEFT JOIN users ON users.id = collections.owner_id
    LEFT JOIN collection_members AS profile_members ON profile_members.collection_id = collections.id AND profile_members.user_id = ?
    LEFT JOIN collection_members AS viewer_members ON viewer_members.collection_id = collections.id AND viewer_members.user_id = ?
    WHERE (collections.owner_id = ? OR profile_members.user_id IS NOT NULL)
      AND (collections.visibility = 'public' OR collections.system_key = 'shared' OR collections.owner_id = ? OR viewer_members.user_id IS NOT NULL)
    ORDER BY CASE WHEN collections.system_key = 'shared' THEN 0 ELSE 1 END, collections.name COLLATE NOCASE
  `).all(profile.id, viewer?.id ?? null, profile.id, viewer?.id ?? null) as Array<{ id: number; name: string; media_type: string; visibility: string; owner_username: string | null; owner_name: string; item_count: number; latest_cover: string | null }>;
  const isOwnProfile = viewer?.id === profile.id;
  const totalItems = collections.reduce((total, collection) => total + collection.item_count, 0);

  return (
    <main className="simple-page profile-page">
      <header className="simple-header"><Link href="/">Home</Link><span>Member profile</span></header>
      <section className="profile-masthead">
        {isOwnProfile ? <ProfilePictureForm username={profile.username} hasPicture={Boolean(profile.avatar_content_type)} /> : <span className={`profile-avatar${profile.avatar_content_type ? " has-image" : ""}`} aria-hidden="true" style={profile.avatar_content_type ? { backgroundImage: `url(/api/users/${encodeURIComponent(profile.username)}/avatar)` } : undefined}>{!profile.avatar_content_type && profile.username.slice(0, 1).toUpperCase()}</span>}
        <div className="profile-identity">
          <h1>{profile.username}</h1>
          <p className="profile-summary">{collections.length} collection{collections.length === 1 ? "" : "s"}<span aria-hidden="true">·</span>{totalItems} title{totalItems === 1 ? "" : "s"}</p>
        </div>
        {isOwnProfile && <span className="profile-owner-mark">Your profile</span>}
      </section>
      <nav className="profile-tabs" aria-label="Profile sections"><a className="selected" href="#collections">Collections</a>{isOwnProfile && <a href="#create-collection">New collection</a>}</nav>
      <section className="profile-collections" id="collections">
        <header className="profile-section-heading"><h2>Collections</h2><span>{collections.length}</span></header>
      <ul className="collection-list" >
        {collections.map((collection) => <li key={collection.id}>
          <Link href={`/collections/${collection.id}`}>
            {collection.latest_cover ? <span className="profile-collection-cover" role="img" aria-label={`${collection.name} artwork`} style={{ backgroundImage: `url(${collection.latest_cover})` }} /> : <span className="profile-collection-cover profile-collection-monogram" aria-hidden="true">{collection.name.slice(0, 1).toUpperCase()}</span>}
            <span className="profile-collection-copy">
            <strong>{collection.name}</strong>
            <span>{collection.item_count} {collection.media_type === "album" ? "albums" : collection.media_type}</span>
            </span>
            <span className={`profile-visibility profile-visibility-${collection.visibility}`}>{collection.visibility}</span>
          </Link>
        </li>)}
      </ul>
      {collections.length === 0 && <p className="profile-empty">No collections to show yet.</p>}
      </section>
      {isOwnProfile && <details className="profile-create" id="create-collection">
        <summary>New collection <span aria-hidden="true">+</span></summary>
        <CreateCollectionForm />
      </details>}
      <nav className="stage-links simple-footer profile-footer" aria-label="Profile navigation"><Link href="/">Home</Link></nav>
    </main>
  );
}