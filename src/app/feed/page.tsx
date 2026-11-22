import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { getDatabase } from "@/lib/db";

type FeedActivity = {
  kind: "collection" | "item" | "review";
  activity_id: number;
  collection_id: number;
  collection_name: string;
  media_type: string;
  actor_username: string;
  item_title: string | null;
  summary: string | null;
  cover_url: string | null;
  created_at: string;
};

type PublicCollection = {
  id: number;
  name: string;
  media_type: string;
  username: string;
  item_count: number;
  cover_url: string | null;
  created_at: string;
};

function formatActivityDate(value: string) {
  return new Intl.DateTimeFormat("en-US", { dateStyle: "medium", timeStyle: "short" }).format(new Date(`${value.replace(" ", "T")}Z`));
}

export default async function ActivityFeedPage() {
  const user = await getCurrentUser();
  if (!user) redirect(`/login?returnTo=${encodeURIComponent("/feed")}`);

  const database = getDatabase();
  const friendActivity = database.prepare(`
    WITH friend_ids(id) AS (
      SELECT friend_id FROM friendships WHERE user_id = ?
      UNION
      SELECT user_id FROM friendships WHERE friend_id = ?
    ), activities AS (
      SELECT 'collection' AS kind, collections.id AS activity_id, collections.id AS collection_id,
        collections.name AS collection_name, collections.media_type, actor.username AS actor_username,
        NULL AS item_title, NULL AS summary,
        (SELECT CASE
          WHEN cover_content_type IS NOT NULL OR (collections.media_type = 'book' AND cover_url IS NOT NULL)
          THEN '/api/collections/' || collection_items.collection_id || '/items/' || collection_items.id || '/cover'
          ELSE cover_url END
         FROM collection_items
         WHERE collection_items.collection_id = collections.id AND (cover_content_type IS NOT NULL OR cover_url IS NOT NULL)
         ORDER BY created_at DESC, id DESC LIMIT 1) AS cover_url,
        collections.created_at
      FROM collections
      JOIN users AS actor ON actor.id = collections.owner_id
      JOIN friend_ids ON friend_ids.id = actor.id
      WHERE collections.visibility = 'public' AND collections.system_key IS NULL

      UNION ALL

      SELECT 'item' AS kind, collection_items.id AS activity_id, collections.id AS collection_id,
        collections.name AS collection_name, collections.media_type, actor.username AS actor_username,
        collection_items.title AS item_title, NULL AS summary,
        CASE
          WHEN collection_items.cover_content_type IS NOT NULL OR (collections.media_type = 'book' AND collection_items.cover_url IS NOT NULL)
          THEN '/api/collections/' || collections.id || '/items/' || collection_items.id || '/cover'
          ELSE collection_items.cover_url END AS cover_url,
        collection_items.created_at
      FROM collection_items
      JOIN collections ON collections.id = collection_items.collection_id
      JOIN users AS actor ON actor.id = collection_items.added_by
      JOIN friend_ids ON friend_ids.id = actor.id
      WHERE collections.visibility = 'public' AND collections.system_key IS NULL

      UNION ALL

      SELECT 'review' AS kind, collection_reviews.id AS activity_id, collections.id AS collection_id,
        collections.name AS collection_name, collections.media_type, actor.username AS actor_username,
        collection_items.title AS item_title, collection_reviews.body AS summary,
        CASE
          WHEN collection_items.cover_content_type IS NOT NULL OR (collections.media_type = 'book' AND collection_items.cover_url IS NOT NULL)
          THEN '/api/collections/' || collections.id || '/items/' || collection_items.id || '/cover'
          ELSE collection_items.cover_url END AS cover_url,
        collection_reviews.updated_at AS created_at
      FROM collection_reviews
      JOIN collection_items ON collection_items.id = collection_reviews.item_id
      JOIN collections ON collections.id = collection_items.collection_id
      JOIN users AS actor ON actor.id = collection_reviews.user_id
      JOIN friend_ids ON friend_ids.id = actor.id
      WHERE collections.visibility = 'public' AND collections.system_key IS NULL
    )
    SELECT * FROM activities ORDER BY created_at DESC, kind, activity_id DESC LIMIT 40
  `).all(user.id, user.id) as FeedActivity[];

  const publicCollections = database.prepare(`
    SELECT collections.id, collections.name, collections.media_type, users.username,
      (SELECT COUNT(*) FROM collection_items WHERE collection_items.collection_id = collections.id) AS item_count,
      (SELECT CASE
        WHEN cover_content_type IS NOT NULL OR (collections.media_type = 'book' AND cover_url IS NOT NULL)
        THEN '/api/collections/' || collection_items.collection_id || '/items/' || collection_items.id || '/cover'
        ELSE cover_url END
       FROM collection_items
       WHERE collection_items.collection_id = collections.id AND (cover_content_type IS NOT NULL OR cover_url IS NOT NULL)
       ORDER BY created_at DESC, id DESC LIMIT 1) AS cover_url,
      collections.created_at
    FROM collections
    JOIN users ON users.id = collections.owner_id
    WHERE collections.visibility = 'public' AND collections.system_key IS NULL
    ORDER BY collections.created_at DESC, collections.id DESC LIMIT 30
  `).all() as PublicCollection[];

  return (
    <main className="simple-page activity-page">
      <header className="simple-header"><Link href={`/profile/${encodeURIComponent(user.username)}`}>Profile</Link><span>Activity</span></header>
      <div className="activity-content">
        <h1>Activity</h1>
        <div className="activity-feed-grid">
          <section className="activity-section" aria-labelledby="friends-activity-heading">
            <h2 id="friends-activity-heading">Friends</h2>
            {friendActivity.length ? <ul className="activity-list">
              {friendActivity.map((activity) => <li className="activity-entry" key={`${activity.kind}-${activity.activity_id}`}>
                {activity.cover_url ? <span className={`activity-cover${activity.media_type === "book" ? " activity-cover-book" : ""}`} role="img" aria-label={`${activity.item_title ?? activity.collection_name} cover`} style={{ backgroundImage: `url(${activity.cover_url})` }} /> : <span className={`activity-cover${activity.media_type === "book" ? " activity-cover-book" : ""}`} aria-hidden="true">{(activity.item_title ?? activity.collection_name).slice(0, 1).toUpperCase()}</span>}
                <div className="activity-entry-copy">
                  <Link href={`/collections/${activity.collection_id}`}>
                    {activity.kind === "collection" ? <>{activity.actor_username} created <strong>{activity.collection_name}</strong></> : activity.kind === "item" ? <>{activity.actor_username} added <strong>{activity.item_title}</strong> to {activity.collection_name}</> : <>{activity.actor_username} reviewed <strong>{activity.item_title}</strong> in {activity.collection_name}</>}
                  </Link>
                  {activity.kind === "review" && activity.summary && <p>{activity.summary.replace(/^[1-5](?:\.5)?\/5(?:\s-\s)?/, "")}</p>}
                  <small>{formatActivityDate(activity.created_at)}</small>
                </div>
              </li>)}
            </ul> : <p className="activity-empty">No public friend activity yet. Add friends from their profiles.</p>}
          </section>
          <section className="activity-section" aria-labelledby="community-feed-heading">
            <h2 id="community-feed-heading">Community</h2>
            {publicCollections.length ? <ul className="activity-list">
              {publicCollections.map((collection) => <li className="activity-entry" key={collection.id}>
                {collection.cover_url ? <span className={`activity-cover${collection.media_type === "book" ? " activity-cover-book" : ""}`} role="img" aria-label={`${collection.name} cover`} style={{ backgroundImage: `url(${collection.cover_url})` }} /> : <span className={`activity-cover${collection.media_type === "book" ? " activity-cover-book" : ""}`} aria-hidden="true">{collection.name.slice(0, 1).toUpperCase()}</span>}
                <div className="activity-entry-copy">
                  <Link href={`/collections/${collection.id}`}><strong>{collection.name}</strong></Link>
                  <small>{collection.username} · {collection.media_type} · {collection.item_count} items · {formatActivityDate(collection.created_at)}</small>
                </div>
              </li>)}
            </ul> : <p className="activity-empty">No public collections yet.</p>}
          </section>
        </div>
      </div>
    </main>
  );
}