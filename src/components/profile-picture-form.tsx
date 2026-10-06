"use client";

import { useRouter } from "next/navigation";
import { useRef, useState } from "react";

export function ProfilePictureForm({ username, hasPicture }: { username: string; hasPicture: boolean }) {
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);
  const [pictureExists, setPictureExists] = useState(hasPicture);
  const [message, setMessage] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const pictureUrl = `/api/users/${encodeURIComponent(username)}/avatar`;

  async function upload(file: File) {
    setMessage("");
    setIsSaving(true);
    const formData = new FormData();
    formData.set("avatar", file);
    const response = await fetch("/api/account/avatar", { method: "POST", body: formData });
    const result = await response.json().catch(() => null) as { error?: string } | null;
    setIsSaving(false);
    if (!response.ok) {
      setMessage(result?.error ?? "Could not update your profile picture.");
      return;
    }
    setPictureExists(true);
    setMessage("Profile picture updated.");
    router.refresh();
  }

  async function removePicture() {
    setMessage("");
    const response = await fetch("/api/account/avatar", { method: "DELETE" });
    const result = await response.json().catch(() => null) as { error?: string } | null;
    if (!response.ok) {
      setMessage(result?.error ?? "Could not remove your profile picture.");
      return;
    }
    setPictureExists(false);
    setMessage("Profile picture removed.");
    router.refresh();
  }

  return <div className="profile-picture-editor">
    <button
      className={`profile-avatar profile-avatar-button${pictureExists ? " has-image" : ""}`}
      type="button"
      aria-label={pictureExists ? "Change profile picture" : "Add profile picture"}
      title={pictureExists ? "Change profile picture" : "Add profile picture"}
      disabled={isSaving}
      onClick={() => inputRef.current?.click()}
      style={pictureExists ? { backgroundImage: `url(${pictureUrl})` } : undefined}
    >
      {!pictureExists && username.slice(0, 1).toUpperCase()}
      <span className="profile-picture-plus" aria-hidden="true">+</span>
      {isSaving && <span className="profile-picture-loading" aria-hidden="true">…</span>}
    </button>
    <input
      ref={inputRef}
      className="profile-picture-input"
      type="file"
      accept="image/jpeg,image/png,image/webp"
      aria-label="Choose a profile picture"
      onChange={(event) => {
        const file = event.currentTarget.files?.[0];
        if (file) void upload(file);
        event.currentTarget.value = "";
      }}
    />
    {(message || isSaving) && <p className="profile-picture-help" role="status">{message || "Uploading..."}</p>}
    {pictureExists && <button className="profile-picture-remove" type="button" onClick={removePicture}>Remove photo</button>}
  </div>;
}