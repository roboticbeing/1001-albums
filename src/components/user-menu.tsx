"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";

export function UserMenu({ username, avatarUrl }: { username?: string; avatarUrl?: string }) {
  const router = useRouter();
  const menuRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [error, setError] = useState("");
  const [avatarOverride, setAvatarOverride] = useState<string | null | undefined>(undefined);
  const profileHref = username ? `/profile/${encodeURIComponent(username)}` : "/login";
  const currentAvatarUrl = avatarOverride === undefined ? avatarUrl : avatarOverride;

  useEffect(() => {
    function updateAvatar(event: Event) {
      const { url } = (event as CustomEvent<{ url: string | null }>).detail;
      setAvatarOverride(url ?? null);
    }
    window.addEventListener("profile-picture-preview", updateAvatar);
    return () => window.removeEventListener("profile-picture-preview", updateAvatar);
  }, []);

  useEffect(() => {
    if (!open) return;
    function closeOnOutsideClick(event: PointerEvent) {
      if (event.target instanceof Node && !menuRef.current?.contains(event.target)) setOpen(false);
    }
    function closeOnEscape(event: KeyboardEvent) {
      if (event.key === "Escape") setOpen(false);
    }
    document.addEventListener("pointerdown", closeOnOutsideClick);
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("pointerdown", closeOnOutsideClick);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, [open]);

  async function signOut() {
    setError("");
    const response = await fetch("/api/auth/logout", { method: "POST" });
    if (!response.ok) {
      setError("Could not sign out. Try again.");
      return;
    }
    setOpen(false);
    router.replace("/login");
    router.refresh();
  }

  return (
    <div className="user-corner" ref={menuRef}>
      <button className="user-corner-trigger" type="button" aria-expanded={open} aria-controls="user-account-menu" onClick={() => setOpen((current) => !current)}>
        {username && <span className={`user-corner-avatar${currentAvatarUrl ? " has-image" : ""}`} aria-hidden="true" style={currentAvatarUrl ? { backgroundImage: `url(${currentAvatarUrl})` } : undefined}>{!currentAvatarUrl && username.slice(0, 1).toUpperCase()}</span>}
        <span className="user-corner-name">{username ?? "Sign in"}</span>
      </button>
      {open && <nav className="user-corner-menu" id="user-account-menu" aria-label="Account menu">
        {username ? <>
          <Link href={profileHref} onClick={() => setOpen(false)}>Profile</Link>
          <Link href={`${profileHref}#collections`} onClick={() => setOpen(false)}>My collections</Link>
          <Link href="/feed" onClick={() => setOpen(false)}>Activity</Link>
          <Link href="/settings" onClick={() => setOpen(false)}>Settings</Link>
          <button type="button" onClick={signOut}>Sign out</button>
        </> : <>
          <Link href="/login" onClick={() => setOpen(false)}>Sign in / Create account</Link>
          <Link href="/api/auth/google" onClick={() => setOpen(false)}>Continue with Google</Link>
        </>}
        {error && <p role="alert">{error}</p>}
      </nav>}
    </div>
  );
}