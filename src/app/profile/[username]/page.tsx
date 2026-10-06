import Link from "next/link";
import { notFound } from "next/navigation";
import { CoverPalette } from "@/components/cover-palette";
import { CollectionManagement } from "@/components/collection-management";
import { CreateCollectionForm } from "@/components/create-collection-form";
import { DiaryChecklist, type DiaryEntry } from "@/components/diary-checklist";
import { ProfilePictureForm } from "@/components/profile-picture-form";
import { getCurrentUser } from "@/lib/auth";
import { ensureCollectionDailyItems } from "@/lib/collections";
import { getDatabase } from "@/lib/db";

type TodayCollectionItem = { collection_id: number; collection_name: string; media_type: string; item_id: number; title: string; creator: string; reviewed: number };

export default async function UserProfilePage({ params }: { params: Promise<{ username: string }> }) {
  const { username } = await params;
  const viewer = await getCurrentUser();
  const database = getDatabase();
  const profile = database.prepare("SELECT id, username, avatar_content_type FROM users WHERE username = ? COLLATE NOCASE").get(username) as { id: number; username: string; avatar_content_type: string | null } | undefined;
  if (!profile) notFound();

  const collections = database.prepare(`
    SELECT DISTINCT collections.id, collections.name, collections.media_type, collections.visibility, collections.owner_id,
      profile_members.role AS profile_role, viewer_members.role AS viewer_role,
      users.username AS owner_username, COALESCE(users.username, 'Shared') AS owner_name,
      (SELECT COUNT(*) FROM collection_items WHERE collection_items.collection_id = collections.id) AS item_count,
      (SELECT CASE WHEN cover_content_type IS NOT NULL THEN '/api/collections/' || collection_items.collection_id || '/items/' || collection_items.id || '/cover' ELSE cover_url END
       FROM collection_items WHERE collection_items.collection_id = collections.id AND (cover_content_type IS NOT NULL OR cover_url IS NOT NULL) ORDER BY created_at DESC, id DESC LIMIT 1) AS latest_cover
    FROM collections
    LEFT JOIN users ON users.id = collections.owner_id
    LEFT JOIN collection_members AS profile_members ON profile_members.collection_id = collections.id AND profile_members.user_id = ?
    LEFT JOIN collection_members AS viewer_members ON viewer_members.collection_id = collections.id AND viewer_members.user_id = ?
    WHERE (collections.owner_id = ? OR profile_members.user_id IS NOT NULL)
      AND (collections.visibility = 'public' OR collections.system_key = 'shared' OR collections.owner_id = ? OR viewer_members.user_id IS NOT NULL)
    ORDER BY CASE WHEN collections.system_key = 'shared' THEN 0 ELSE 1 END, collections.name COLLATE NOCASE
  `).all(profile.id, viewer?.id ?? null, profile.id, viewer?.id ?? null) as Array<{ id: number; name: string; media_type: string; visibility: string; owner_id: number | null; profile_role: "owner" | "member" | null; viewer_role: "owner" | "member" | null; owner_username: string | null; owner_name: string; item_count: number; latest_cover: string | null }>;
  const isOwnProfile = viewer?.id === profile.id;
  const totalItems = collections.reduce((total, collection) => total + collection.item_count, 0);
  const avatarUrl = profile.avatar_content_type ? `/api/users/${encodeURIComponent(profile.username)}/avatar` : null;
  const today = new Date().toISOString().slice(0, 10);
  for (const collection of collections) ensureCollectionDailyItems(database, collection.id, today);
  const todayPicks = collections.length ? database.prepare(`
    SELECT collection_daily_items.collection_id, collections.name AS collection_name, collections.media_type,
      collection_items.id AS item_id, collection_items.title, collection_items.creator,
      EXISTS (SELECT 1 FROM collection_ratings WHERE collection_ratings.item_id = collection_items.id AND collection_ratings.user_id = ?) AS reviewed
    FROM collection_daily_items
    JOIN collections ON collections.id = collection_daily_items.collection_id
    JOIN collection_items ON collection_items.id = collection_daily_items.item_id
    WHERE collection_daily_items.day = ? AND collection_daily_items.collection_id IN (${collections.map(() => "?").join(", ")})
    ORDER BY collections.name COLLATE NOCASE
  `).all(profile.id, today, ...collections.map((collection) => collection.id)) as TodayCollectionItem[] : [];
  const todayStatuses = isOwnProfile && collections.length ? database.prepare(`
    SELECT collection_id, item_id, status FROM collection_diary_status
    WHERE user_id = ? AND day = ? AND collection_id IN (${collections.map(() => "?").join(", ")})
  `).all(profile.id, today, ...collections.map((collection) => collection.id)) as Array<{ collection_id: number; item_id: number; status: "done" | "unfinished" }> : [];
  const todayStatusByItem = new Map(todayStatuses.map((entry) => [`${entry.collection_id}:${entry.item_id}`, entry.status]));
  const todayDiaryEntries: DiaryEntry[] = todayPicks.map((pick) => ({
    collectionId: pick.collection_id,
    collectionName: pick.collection_name,
    mediaType: pick.media_type,
    itemId: pick.item_id,
    title: pick.title,
    creator: pick.creator,
    day: today,
    status: pick.reviewed && todayStatusByItem.get(`${pick.collection_id}:${pick.item_id}`) === "done" ? "done" : "unfinished",
    reviewed: Boolean(pick.reviewed),
  }));

  return (
    <CoverPalette imageUrl={avatarUrl} listenForProfilePictureUpdates>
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
      <section className="today-media" aria-labelledby="today-media-heading">
        <div className="today-media-heading-row">
          <h2 id="today-media-heading">What is {profile.username} into today?</h2>
          <Link href={`/diary/${encodeURIComponent(profile.username)}`}>Diary</Link>
        </div>
        {todayPicks.length ? <DiaryChecklist initialEntries={todayDiaryEntries} editable={isOwnProfile} /> : <p className="today-media-empty">Nothing scheduled from active collections today.</p>}
      </section>
      <nav className="profile-tabs" aria-label="Profile sections"><a className="selected" href="#collections">Collections</a>{isOwnProfile && <a href="#create-collection">New collection</a>}</nav>
      <section className="profile-collections" id="collections">
        <header className="profile-section-heading"><h2>Collections</h2><span>{collections.length}</span>{isOwnProfile && <Link className="profile-create-book-link" href="#create-collection">Create book collection</Link>}</header>
      <ul className="collection-list" >
        {collections.map((collection) => {
          const isCollectionOwner = collection.owner_id === profile.id || collection.profile_role === "owner";
          const canAddBooks = collection.media_type === "book" && viewer && (collection.owner_id === viewer.id || (collection.visibility === "group" && collection.viewer_role !== null));
          return <li key={collection.id}>
            <div className="profile-collection-row">
              <Link href={`/collections/${collection.id}`}>
                {collection.latest_cover ? <span className="profile-collection-cover" role="img" aria-label={`${collection.name} artwork`} style={{ backgroundImage: `url(${collection.latest_cover})` }} /> : <span className="profile-collection-cover profile-collection-monogram" aria-hidden="true">{collection.name.slice(0, 1).toUpperCase()}</span>}
                <span className="profile-collection-copy">
                  <strong>{collection.name}</strong>
                  <span>{collection.item_count} {collection.media_type === "book" ? "books" : "albums"}</span>
                </span>
                <span className={`profile-visibility profile-visibility-${collection.visibility}`}>{collection.visibility}</span>
              </Link>
              {(isOwnProfile && isCollectionOwner || canAddBooks) && <div className="profile-collection-actions">
                {canAddBooks && <Link className="collection-action" href={`/add?collectionId=${collection.id}&mediaType=book`}>Add books</Link>}
                {isOwnProfile && isCollectionOwner && <CollectionManagement collectionId={collection.id} initialName={collection.name} initialVisibility={collection.visibility} />}
              </div>}
            </div>
          </li>;
        })}
      </ul>
      {collections.length === 0 && <p className="profile-empty">No collections to show yet.</p>}
      </section>
      {isOwnProfile && <details className="profile-create" id="create-collection" open>
        <summary>New collection <span aria-hidden="true">+</span></summary>
        <CreateCollectionForm />
      </details>}
      <nav className="stage-links simple-footer profile-footer" aria-label="Profile navigation"><Link href="/">Home</Link></nav>
    </main>
    </CoverPalette>
  );
}