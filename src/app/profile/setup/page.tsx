import Link from "next/link";
import { redirect } from "next/navigation";
import { ChooseUsernameForm } from "@/components/choose-username-form";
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
      <section className="auth-content">
        <p className="section-label">ONE LAST STEP</p>
        <h1>Choose a username</h1>
        <p className="simple-copy">This is how you’ll appear in collections. Usernames use 3-24 letters, numbers, or underscores.</p>
        <ChooseUsernameForm suggestedUsername={user.username} returnTo={returnTo} />
      </section>
    </main>
  );
}