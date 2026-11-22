"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";

export type PendingCollectionInvitation = {
  id: number;
  collection_name: string;
  media_type: string;
  inviter_username: string;
};

export type PendingFriendRequest = { id: number; requester_id: number; requester_username: string };
export type FriendSummary = { id: number; username: string };
export type CollectionInvitePolicy = "all" | "friends" | "none";

export function AccountSettings({ invitationPolicy, initialInvitations, initialFriendRequests, initialFriends }: { invitationPolicy: CollectionInvitePolicy; initialInvitations: PendingCollectionInvitation[]; initialFriendRequests: PendingFriendRequest[]; initialFriends: FriendSummary[] }) {
  const router = useRouter();
  const [policy, setPolicy] = useState<CollectionInvitePolicy>(invitationPolicy);
  const [invitations, setInvitations] = useState(initialInvitations);
  const [friendRequests, setFriendRequests] = useState(initialFriendRequests);
  const [friends, setFriends] = useState(initialFriends);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [error, setError] = useState("");

  async function updateInvitePolicy(nextPolicy: CollectionInvitePolicy) {
    const previousValue = policy;
    setPolicy(nextPolicy);
    setBusyAction("policy");
    setError("");
    try {
      const response = await fetch("/api/account/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ collectionInvitePolicy: nextPolicy }),
      });
      const result = await response.json().catch(() => null) as { error?: string } | null;
      if (!response.ok) {
        setPolicy(previousValue);
        setError(result?.error ?? "Could not update your settings.");
      }
    } catch {
      setPolicy(previousValue);
      setError("Could not reach the server. Try again.");
    } finally {
      setBusyAction(null);
    }
  }

  async function respondToInvitation(invitationId: number, action: "accept" | "decline") {
    setBusyAction(`collection-${invitationId}`);
    setError("");
    try {
      const response = await fetch(`/api/account/invitations/${invitationId}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action }),
      });
      const result = await response.json().catch(() => null) as { error?: string } | null;
      if (!response.ok) {
        setError(result?.error ?? "Could not respond to that invitation.");
        return;
      }
      setInvitations((current) => current.filter((invitation) => invitation.id !== invitationId));
      router.refresh();
    } catch {
      setError("Could not reach the server. Try again.");
    } finally {
      setBusyAction(null);
    }
  }

  async function respondToFriendRequest(requestId: number, action: "accept" | "decline") {
    setBusyAction(`friend-request-${requestId}`);
    setError("");
    try {
      const response = await fetch(`/api/account/friend-requests/${requestId}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action }),
      });
      const result = await response.json().catch(() => null) as { error?: string } | null;
      if (!response.ok) {
        setError(result?.error ?? "Could not respond to that friend request.");
        return;
      }
      const request = friendRequests.find((item) => item.id === requestId);
      setFriendRequests((current) => current.filter((item) => item.id !== requestId));
      if (action === "accept" && request) setFriends((current) => [...current, { id: request.requester_id, username: request.requester_username }]);
      router.refresh();
    } catch {
      setError("Could not reach the server. Try again.");
    } finally {
      setBusyAction(null);
    }
  }

  async function removeFriend(friendId: number) {
    setBusyAction(`friend-${friendId}`);
    setError("");
    try {
      const response = await fetch(`/api/account/friends/${friendId}`, { method: "DELETE" });
      const result = await response.json().catch(() => null) as { error?: string } | null;
      if (!response.ok) {
        setError(result?.error ?? "Could not remove that friend.");
        return;
      }
      setFriends((current) => current.filter((friend) => friend.id !== friendId));
      router.refresh();
    } catch {
      setError("Could not reach the server. Try again.");
    } finally {
      setBusyAction(null);
    }
  }

  return <>
    {error && <p className="settings-message" role="alert">{error}</p>}
    <section className="settings-section" aria-labelledby="invite-settings-heading">
      <h2 id="invite-settings-heading">Collection invites</h2>
      <label className="settings-select-label" htmlFor="collection-invite-policy">Who can send you collection invitations?</label>
      <select id="collection-invite-policy" value={policy} disabled={busyAction !== null} onChange={(event) => void updateInvitePolicy(event.currentTarget.value as CollectionInvitePolicy)}>
        <option value="all">Everyone</option>
        <option value="friends">Friends only</option>
        <option value="none">No one</option>
      </select>
      <small className="settings-note">Invite links remain optional; you choose whether to join.</small>
    </section>
    <section className="settings-section" aria-labelledby="pending-invitations-heading">
      <h2 id="pending-invitations-heading">Pending invitations</h2>
      {invitations.length ? <div className="settings-invitations">
        {invitations.map((invitation) => <article className="settings-invitation" key={invitation.id}>
          <div className="settings-invitation-copy">
            <strong>{invitation.collection_name}</strong>
            <small>{invitation.media_type} collection · invited by {invitation.inviter_username}</small>
          </div>
          <div className="settings-invitation-actions">
            <button type="button" disabled={busyAction !== null} onClick={() => void respondToInvitation(invitation.id, "accept")}>{busyAction === `collection-${invitation.id}` ? "Please wait..." : "Accept"}</button>
            <button type="button" disabled={busyAction !== null} onClick={() => void respondToInvitation(invitation.id, "decline")}>Decline</button>
          </div>
        </article>)}
      </div> : <p className="settings-empty">No pending collection invitations.</p>}
    </section>
    <section className="settings-section" aria-labelledby="friend-requests-heading">
      <h2 id="friend-requests-heading">Friend requests</h2>
      {friendRequests.length ? <div className="settings-invitations">
        {friendRequests.map((request) => <article className="settings-invitation" key={request.id}>
          <div className="settings-invitation-copy"><strong>{request.requester_username}</strong><small>Wants to be friends</small></div>
          <div className="settings-invitation-actions">
            <button type="button" disabled={busyAction !== null} onClick={() => void respondToFriendRequest(request.id, "accept")}>{busyAction === `friend-request-${request.id}` ? "Please wait..." : "Accept"}</button>
            <button type="button" disabled={busyAction !== null} onClick={() => void respondToFriendRequest(request.id, "decline")}>Decline</button>
          </div>
        </article>)}
      </div> : <p className="settings-empty">No pending friend requests.</p>}
    </section>
    <section className="settings-section" aria-labelledby="friends-heading">
      <h2 id="friends-heading">Friends</h2>
      {friends.length ? <div className="settings-invitations">
        {friends.map((friend) => <article className="settings-invitation" key={friend.id}>
          <Link className="settings-friend-link" href={`/profile/${encodeURIComponent(friend.username)}`}>{friend.username}</Link>
          <div className="settings-invitation-actions"><button type="button" disabled={busyAction !== null} onClick={() => void removeFriend(friend.id)}>{busyAction === `friend-${friend.id}` ? "Removing..." : "Remove"}</button></div>
        </article>)}
      </div> : <p className="settings-empty">No friends yet.</p>}
    </section>
  </>;
}