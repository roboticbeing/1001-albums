import Link from "next/link";
import { notFound } from "next/navigation";
import { CoverPalette } from "@/components/cover-palette";
import { CollectionManagement } from "@/components/collection-management";
import { CreateCollectionForm } from "@/components/create-collection-form";
import { DiaryChecklist, type DiaryEntry } from "@/components/diary-checklist";
import { FriendRequestButton, type FriendRequestStatus } from "@/components/friend-request-button";
import { InviteCollectionMemberForm } from "@/components/invite-collection-member-form";
import { JoinCollectionButton } from "@/components/join-collection-button";
import { ProfilePictureForm } from "@/components/profile-picture-form";
import { getCurrentUser } from "@/lib/auth";
import { ensureCollectionDailyItems } from "@/lib/collections";
import { getDatabase } from "@/lib/db";
import { getLocalDateKey } from "@/lib/date";

type TodayCollectionItem = { collection_id: number; collection_name: string; media_type: string; item_id: number; title: string; creator: string; cover_url: string | null; reviewed: number; rating: number | null; review: string | null };
type ProfileReviewRow = { id: number; item_id: number; body: string; created_at: string; updated_at: string; title: string; cover_url: string | null; collection_id: number; collection_name: string; media_type: string; score: number | null; listened_on: string | null };

export default async function UserProfilePage({ params, searchParams }: { params: Promise<{ username: string }>; searchParams: Promise<{ view?: string | string[] }> }) {
  const { username } = await params;
  const query = await searchParams;
  const requestedView = Array.isArray(query.view) ? query.view[0] : query.view;
  const profileView = requestedView === "reviews" || requestedView === "collections" ? requestedView : "today";
  const viewer = await getCurrentUser();
  const database = getDatabase();
  const profile = database.prepare("SELECT id, username, display_name, avatar_content_type FROM users WHERE username = ? COLLATE NOCASE").get(username) as { id: number; username: string; display_name: string; avatar_content_type: string | null } | undefined;
  if (!profile) notFound();
  const profileHref = `/profile/${encodeURIComponent(profile.username)}`;

  const collections = database.prepare(`
    SELECT DISTINCT collections.id, collections.name, collections.media_type, collections.visibility, collections.is_group, collections.join_rule, collections.owner_id,
      profile_members.role AS profile_role, viewer_members.role AS viewer_role,
      users.username AS owner_username, COALESCE(users.username, 'Shared') AS owner_name,
      (SELECT COUNT(*) FROM collection_items WHERE collection_items.collection_id = collections.id) AS item_count,
      (SELECT CASE WHEN cover_content_type IS NOT NULL OR (collections.media_type = 'book' AND cover_url IS NOT NULL) THEN '/api/collections/' || collection_items.collection_id || '/items/' || collection_items.id || '/cover' ELSE cover_url END
       FROM collection_items WHERE collection_items.collection_id = collections.id AND (cover_content_type IS NOT NULL OR cover_url IS NOT NULL) ORDER BY created_at DESC, id DESC LIMIT 1) AS latest_cover
    FROM collections
    LEFT JOIN users ON users.id = collections.owner_id
    LEFT JOIN collection_members AS profile_members ON profile_members.collection_id = collections.id AND profile_members.user_id = ?
    LEFT JOIN collection_members AS viewer_members ON viewer_members.collection_id = collections.id AND viewer_members.user_id = ?
    WHERE (collections.owner_id = ? OR profile_members.user_id IS NOT NULL)
      AND (collections.visibility = 'public' OR collections.system_key = 'shared' OR collections.owner_id = ? OR (collections.is_group = 1 AND viewer_members.user_id IS NOT NULL))
    ORDER BY CASE WHEN collections.system_key = 'shared' THEN 0 ELSE 1 END, collections.name COLLATE NOCASE
  `).all(profile.id, viewer?.id ?? null, profile.id, viewer?.id ?? null) as Array<{ id: number; name: string; media_type: string; visibility: string; is_group: number; join_rule: "none" | "anyone" | "friends" | "invite_only"; owner_id: number | null; profile_role: "owner" | "member" | null; viewer_role: "owner" | "member" | null; owner_username: string | null; owner_name: string; item_count: number; latest_cover: string | null }>;
  const isOwnProfile = viewer?.id === profile.id;
  let friendRequestStatus: FriendRequestStatus | undefined;
  if (viewer && !isOwnProfile) {
    const firstUserId = Math.min(viewer.id, profile.id);
    const secondUserId = Math.max(viewer.id, profile.id);
    if (database.prepare("SELECT 1 FROM friendships WHERE user_id = ? AND friend_id = ?").get(firstUserId, secondUserId)) {
      friendRequestStatus = "friends";
    } else if (database.prepare("SELECT 1 FROM friend_requests WHERE requester_id = ? AND recipient_id = ? AND status = 'pending'").get(viewer.id, profile.id)) {
      friendRequestStatus = "sent";
    } else if (database.prepare("SELECT 1 FROM friend_requests WHERE requester_id = ? AND recipient_id = ? AND status = 'pending'").get(profile.id, viewer.id)) {
      friendRequestStatus = "incoming";
    } else {
      friendRequestStatus = "none";
    }
  }
  const avatarUrl = profile.avatar_content_type ? `/api/users/${encodeURIComponent(profile.username)}/avatar` : null;
  const today = getLocalDateKey();
  for (const collection of collections) ensureCollectionDailyItems(database, collection.id, today);
  const todayPicks = collections.length ? database.prepare(`
    SELECT collection_daily_items.collection_id, collections.name AS collection_name, collections.media_type,
      collection_items.id AS item_id, collection_items.title, collection_items.creator,
      CASE WHEN collection_items.cover_content_type IS NOT NULL OR (collections.media_type = 'book' AND collection_items.cover_url IS NOT NULL) THEN '/api/collections/' || collection_items.collection_id || '/items/' || collection_items.id || '/cover' ELSE collection_items.cover_url END AS cover_url,
      EXISTS (SELECT 1 FROM collection_ratings WHERE collection_ratings.item_id = collection_items.id AND collection_ratings.user_id = ?) AS reviewed,
      (SELECT score FROM collection_ratings WHERE collection_ratings.item_id = collection_items.id AND collection_ratings.user_id = ?) AS rating,
      (SELECT body FROM collection_reviews WHERE collection_reviews.item_id = collection_items.id AND collection_reviews.user_id = ?) AS review
    FROM collection_daily_items
    JOIN collections ON collections.id = collection_daily_items.collection_id
    JOIN collection_items ON collection_items.id = collection_daily_items.item_id
    WHERE collection_daily_items.day = ? AND collection_daily_items.collection_id IN (${collections.map(() => "?").join(", ")})
    ORDER BY collections.name COLLATE NOCASE
  `).all(profile.id, profile.id, profile.id, today, ...collections.map((collection) => collection.id)) as TodayCollectionItem[] : [];
  const todayDiaryEntries: DiaryEntry[] = todayPicks.map((pick) => ({
    collectionId: pick.collection_id,
    collectionName: pick.collection_name,
    mediaType: pick.media_type,
    itemId: pick.item_id,
    title: pick.title,
    creator: pick.creator,
    coverUrl: pick.cover_url,
    day: today,
    status: pick.reviewed ? "done" : "unfinished",
    reviewed: Boolean(pick.reviewed),
    rating: pick.rating,
    review: pick.review,
  }));
  const profileReviews = database.prepare(`
    SELECT collection_reviews.id, collection_reviews.item_id, collection_reviews.body,
      collection_reviews.created_at, collection_reviews.updated_at, collection_items.title,
      CASE WHEN collection_items.cover_content_type IS NOT NULL OR (collections.media_type = 'book' AND collection_items.cover_url IS NOT NULL)
        THEN '/api/collections/' || collections.id || '/items/' || collection_items.id || '/cover'
        ELSE collection_items.cover_url END AS cover_url,
      collections.id AS collection_id, collections.name AS collection_name, collections.media_type,
      collection_ratings.score,
      (SELECT MIN(collection_daily_items.day) FROM collection_daily_items
       WHERE collection_daily_items.collection_id = collections.id AND collection_daily_items.item_id = collection_items.id) AS listened_on
    FROM collection_reviews
    JOIN collection_items ON collection_items.id = collection_reviews.item_id
    JOIN collections ON collections.id = collection_items.collection_id
    LEFT JOIN collection_ratings ON collection_ratings.item_id = collection_reviews.item_id
      AND collection_ratings.user_id = collection_reviews.user_id
    WHERE collection_reviews.user_id = ?
      AND (
        collections.visibility = 'public'
        OR collections.system_key IN ('shared', 'shared_songs')
        OR collections.owner_id = ?
        OR (collections.is_group = 1 AND EXISTS (SELECT 1 FROM collection_members WHERE collection_members.collection_id = collections.id AND collection_members.user_id = ?))
      )
    ORDER BY collection_reviews.updated_at DESC, collection_reviews.id DESC
  `).all(profile.id, viewer?.id ?? null, viewer?.id ?? null) as ProfileReviewRow[];

  return (
    <CoverPalette imageUrl={avatarUrl} listenForProfilePictureUpdates>
    <main className="simple-page profile-page">
      <header className="simple-header"><Link href="/">Home</Link></header>
      <section className="profile-masthead">
        {isOwnProfile ? <ProfilePictureForm username={profile.username} hasPicture={Boolean(profile.avatar_content_type)} /> : <span className={`profile-avatar${profile.avatar_content_type ? " has-image" : ""}`} aria-hidden="true" style={profile.avatar_content_type ? { backgroundImage: `url(/api/users/${encodeURIComponent(profile.username)}/avatar)` } : undefined}>{!profile.avatar_content_type && profile.username.slice(0, 1).toUpperCase()}</span>}
        <div className="profile-identity">
          <h1><Link href={profileHref}>{profile.display_name || profile.username}</Link></h1>
          <div className="profile-meta-line">
            <p className="profile-summary"><Link href={`${profileHref}?view=collections`} aria-current={profileView === "collections" ? "page" : undefined}>{collections.length} collection{collections.length === 1 ? "" : "s"}</Link><span aria-hidden="true">·</span></p>
            <nav className="profile-inline-nav" aria-label={`${profile.username} profile sections`}>
              <Link href={`${profileHref}?view=reviews`} aria-current={profileView === "reviews" ? "page" : undefined}>Reviews</Link><span aria-hidden="true">·</span>
              <Link href={`/diary/${encodeURIComponent(profile.username)}`}>Diary</Link>
            </nav>
          </div>
          {friendRequestStatus && <FriendRequestButton username={profile.username} initialStatus={friendRequestStatus} />}
        </div>
      </section>
      <div className={`profile-content-grid profile-content-view-${profileView}`}>
        {profileView === "today" && <section className="today-media profile-today" aria-labelledby="today-media-heading">
          <div className="today-media-heading-row">
            <h2 id="today-media-heading">What is {profile.username} into today?</h2>
          </div>
          {todayPicks.length ? <DiaryChecklist entries={todayDiaryEntries} /> : <p className="today-media-empty">Nothing scheduled from active collections today.</p>}
        </section>}
        {profileView === "reviews" && <section className="profile-reviews" id="reviews" aria-labelledby="profile-reviews-heading">
          <header className="profile-section-heading">
            <h2 id="profile-reviews-heading">Reviews</h2><span>{profileReviews.length}</span>
          </header>
          {profileReviews.length ? <ul className="profile-review-list">
            {profileReviews.map((review) => {
              const reviewText = review.body.replace(/^[1-5](?:\.5)?\/5(?:\s-\s)?/, "");
              const updatedDate = new Date(`${review.updated_at.replace(" ", "T")}Z`);
              const displayDate = new Intl.DateTimeFormat("en-US", { dateStyle: "medium", timeZone: "UTC" }).format(updatedDate);
              const reviewHref = review.listened_on ? `/collections/${review.collection_id}?day=${review.listened_on}` : `/collections/${review.collection_id}`;
              return <li className="profile-review-entry" key={review.id}>
                {review.cover_url ? <Link className="profile-review-cover" href={reviewHref} aria-label={`${review.title} cover`} style={{ backgroundImage: `url(${review.cover_url})` }} /> : <span className="profile-review-cover profile-review-cover-empty" aria-hidden="true">{review.title.slice(0, 1).toUpperCase()}</span>}
                <div className="profile-review-content">
                  <div className="profile-review-heading">
                    <div>
                      <Link className="profile-review-title" href={reviewHref}>{review.title}</Link>
                      <p className="profile-review-context">{review.collection_name}<span aria-hidden="true">·</span>{review.media_type}</p>
                    </div>
                    <time dateTime={`${review.updated_at.replace(" ", "T")}Z`}>{displayDate}</time>
                  </div>
                  {review.score !== null && <p className="profile-review-rating"><span aria-hidden="true">★</span> {Number.isInteger(review.score) ? review.score : review.score.toFixed(1)} / 5</p>}
                  {reviewText && <p className="profile-review-body">{reviewText}</p>}
                </div>
              </li>;
            })}
          </ul> : <p className="profile-review-empty">No reviews yet.</p>}
        </section>}
        {profileView === "collections" && <section className="profile-collections" id="collections">
          <header className="profile-section-heading">
            <h2>Collections</h2><span>{collections.length}</span>
            {isOwnProfile && <details className="profile-create" id="create-collection">
              <summary>New collection <span aria-hidden="true">+</span></summary>
              <CreateCollectionForm />
            </details>}
          </header>
          <ul className="collection-list">
            {collections.map((collection) => {
              const isCollectionOwner = collection.owner_id === profile.id || collection.profile_role === "owner";
              const canAddItems = Boolean(viewer && (collection.owner_id === viewer.id || (collection.is_group === 1 && collection.viewer_role !== null)));
              const friendshipIds = viewer && collection.join_rule === "friends" && collection.owner_id !== null
                ? [Math.min(viewer.id, collection.owner_id), Math.max(viewer.id, collection.owner_id)]
                : null;
              const isFriend = friendshipIds ? Boolean(database.prepare("SELECT 1 FROM friendships WHERE user_id = ? AND friend_id = ?").get(...friendshipIds)) : false;
              const canJoin = Boolean(viewer && collection.owner_id !== viewer.id && collection.viewer_role === null && collection.visibility === "public" && (collection.join_rule === "anyone" || (collection.join_rule === "friends" && isFriend)));
              const itemLabel = collection.media_type === "book" ? "books" : collection.media_type === "song" ? "songs" : "albums";
              return <li key={collection.id}>
                <div className="profile-collection-row">
                  <Link href={`/collections/${collection.id}`}>
                    {collection.latest_cover ? <span className="profile-collection-cover" role="img" aria-label={`${collection.name} artwork`} style={{ backgroundImage: `url(${collection.latest_cover})` }} /> : <span className="profile-collection-cover profile-collection-monogram" aria-hidden="true">{collection.name.slice(0, 1).toUpperCase()}</span>}
                    <span className="profile-collection-copy">
                      <strong>{collection.name}</strong>
                      <span>{collection.item_count} {collection.media_type === "book" ? "books" : collection.media_type === "song" ? "songs" : "albums"}</span>
                    </span>
                    <span className={`profile-visibility profile-visibility-${collection.visibility}`}>{collection.is_group === 1 ? `Group · ${collection.visibility}` : collection.visibility}</span>
                  </Link>
                  {(isOwnProfile && isCollectionOwner || canAddItems || canJoin) && <div className="profile-collection-actions">
                    {canAddItems && <Link className="profile-add-item" href={`/add?collectionId=${collection.id}&mediaType=${collection.media_type}`} aria-label={`Add ${itemLabel}`} title={`Add ${itemLabel}`}><span aria-hidden="true" /></Link>}
                    {canJoin && <JoinCollectionButton collectionId={collection.id} />}
                    {isOwnProfile && isCollectionOwner && collection.join_rule !== "none" && <InviteCollectionMemberForm collectionId={collection.id} canCreateLink={collection.join_rule === "anyone" || collection.join_rule === "friends"} joinRule={collection.join_rule === "friends" ? "friends" : "anyone"} />}
                    {isOwnProfile && isCollectionOwner && <CollectionManagement collectionId={collection.id} initialName={collection.name} initialVisibility={collection.visibility} initialJoinRule={collection.join_rule} />}
                  </div>}
                </div>
              </li>;
            })}
          </ul>
          {collections.length === 0 && <p className="profile-empty">No collections to show yet.</p>}
        </section>}
      </div>
    </main>
    </CoverPalette>
  );
}