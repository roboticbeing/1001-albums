"use client";

import { useEffect, useRef, useState } from "react";

export function ProfilePictureForm({ username, hasPicture }: { username: string; hasPicture: boolean }) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [pictureExists, setPictureExists] = useState(hasPicture);
  const [savedPictureUrl, setSavedPictureUrl] = useState(`/api/users/${encodeURIComponent(username)}/avatar`);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [message, setMessage] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const pictureUrl = `/api/users/${encodeURIComponent(username)}/avatar`;

  useEffect(() => {
    if (!previewUrl) return;
    return () => URL.revokeObjectURL(previewUrl);
  }, [previewUrl]);

  async function upload(file: File) {
    const previousPictureExists = pictureExists;
    const nextPreviewUrl = URL.createObjectURL(file);
    setPreviewUrl(nextPreviewUrl);
    setPictureExists(true);
    setMessage("");
    setIsSaving(true);
    window.dispatchEvent(new CustomEvent("profile-picture-preview", { detail: { url: nextPreviewUrl } }));

    try {
      const formData = new FormData();
      formData.set("avatar", file);
      const response = await fetch("/api/account/avatar", { method: "POST", body: formData });
      const result = await response.json().catch(() => null) as { error?: string } | null;
      if (!response.ok) {
        setPreviewUrl(null);
        setPictureExists(previousPictureExists);
        window.dispatchEvent(new CustomEvent("profile-picture-preview", { detail: { url: previousPictureExists ? savedPictureUrl : null } }));
        setMessage(result?.error ?? "Could not update your profile picture.");
        return;
      }

      const updatedPictureUrl = `${pictureUrl}?updated=${Date.now()}`;
      setSavedPictureUrl(updatedPictureUrl);
      setPreviewUrl(null);
      window.dispatchEvent(new CustomEvent("profile-picture-preview", { detail: { url: updatedPictureUrl } }));
      setMessage("Profile picture updated.");
    } catch {
      setPreviewUrl(null);
      setPictureExists(previousPictureExists);
      window.dispatchEvent(new CustomEvent("profile-picture-preview", { detail: { url: previousPictureExists ? savedPictureUrl : null } }));
      setMessage("Could not update your profile picture.");
    } finally {
      setIsSaving(false);
    }
  }

  return <div className="profile-picture-editor">
    <button
      className={`profile-avatar profile-avatar-button${pictureExists ? " has-image" : ""}`}
      type="button"
      aria-label={pictureExists ? "Change profile picture" : "Add profile picture"}
      title={pictureExists ? "Change profile picture" : "Add profile picture"}
      disabled={isSaving}
      onClick={() => inputRef.current?.click()}
      style={pictureExists ? { backgroundImage: `url(${previewUrl ?? savedPictureUrl})` } : undefined}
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
    {(message || isSaving) && <p className="profile-picture-status" role="status">{message || "Uploading..."}</p>}
  </div>;
}