import Link from "next/link";
import { redirect } from "next/navigation";
import { AccountSettings, type FriendSummary, type PendingCollectionInvitation, type PendingFriendRequest } from "@/components/account-settings";
import { getCurrentUser } from "@/lib/auth";
import { getDatabase } from "@/lib/db";

export default async function SettingsPage() {
  const user = await getCurrentUser();
  if (!user) redirect(`/login?returnTo=${encodeURIComponent("/settings")}`);

  const database = getDatabase();
  const settings = database.prepare("SELECT collection_invite_policy FROM settings WHERE user_id = ?").get(user.id) as { collection_invite_policy: "all" | "friends" | "none" } | undefined;
  const invitations = database.prepare(`
    SELECT collection_invitations.id, collections.name AS collection_name, collections.media_type,
      users.username AS inviter_username
    FROM collection_invitations
    JOIN collections ON collections.id = collection_invitations.collection_id
    JOIN users ON users.id = collection_invitations.inviter_id
    WHERE collection_invitations.invitee_id = ? AND collection_invitations.status = 'pending'
    ORDER BY collection_invitations.created_at DESC, collection_invitations.id DESC
  `).all(user.id) as PendingCollectionInvitation[];
  const friendRequests = database.prepare(`
    SELECT friend_requests.id, friend_requests.requester_id, users.username AS requester_username
    FROM friend_requests
    JOIN users ON users.id = friend_requests.requester_id
    WHERE friend_requests.recipient_id = ? AND friend_requests.status = 'pending'
    ORDER BY friend_requests.created_at DESC, friend_requests.id DESC
  `).all(user.id) as PendingFriendRequest[];
  const friends = database.prepare(`
    SELECT users.id, users.username
    FROM friendships
    JOIN users ON users.id = CASE WHEN friendships.user_id = ? THEN friendships.friend_id ELSE friendships.user_id END
    WHERE friendships.user_id = ? OR friendships.friend_id = ?
    ORDER BY users.username COLLATE NOCASE
  `).all(user.id, user.id, user.id) as FriendSummary[];

  return (
    <main className="simple-page settings-page">
      <header className="simple-header"><Link href={`/profile/${encodeURIComponent(user.username)}`}>Profile</Link><span>Settings</span></header>
      <section className="settings-content">
        <h1>Settings</h1>
        <AccountSettings
          invitationPolicy={settings?.collection_invite_policy ?? "all"}
          initialInvitations={invitations}
          initialFriendRequests={friendRequests}
          initialFriends={friends}
        />
      </section>
    </main>
  );
}