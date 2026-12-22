import Link from "next/link";
import { redirect } from "next/navigation";
import { ChooseUsernameForm } from "@/components/choose-username-form";
import { ProfilePictureForm } from "@/components/profile-picture-form";
import { getCurrentUser } from "@/lib/auth";
import { getSafeReturnTo } from "@/lib/redirect";

export default async function ChooseUsernamePage({ searchParams }: { searchParams: Promise<{ returnTo?: string | string[] }> }) {
  const params = await searchParams;
  const returnTo = getSafeReturnTo(Array.isArray(params.returnTo) ? params.returnTo[0] : params.returnTo);
  const user = await getCurrentUser();
  if (!user) redirect(`/login?returnTo=${encodeURIComponent(returnTo)}`);
  if (user.username_confirmed) redirect(returnTo);

  return (
    <main className="simple-page auth-page">
      <header className="simple-header"><Link href="/">Home</Link><span>Profile</span></header>
      <section className="auth-content profile-setup-layout">
        <div className="profile-setup-heading">
          <p className="section-label">ONE LAST STEP</p>
          <h1>Set up your profile</h1>
          <p className="simple-copy">Choose how you’ll appear to the people you share collections with.</p>
        </div>
        <div className="profile-setup-card">
          <div className="profile-setup-avatar">
            <ProfilePictureForm username={user.username} hasPicture={Boolean(user.avatar_content_type)} />
            <p>Profile picture</p>
            <small>Optional</small>
          </div>
          <ChooseUsernameForm suggestedUsername={user.username} suggestedDisplayName={user.display_name || user.username} returnTo={returnTo} />
        </div>
      </section>
    </main>
  );
}