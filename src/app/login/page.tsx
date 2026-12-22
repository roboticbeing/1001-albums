import Link from "next/link";
import { AuthForm } from "@/components/auth-form";
import { getSafeReturnTo } from "@/lib/redirect";

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ error?: string | string[]; mode?: string | string[]; returnTo?: string | string[] }> }) {
  const params = await searchParams;
  const initialMode = params.mode === "signup" || (Array.isArray(params.mode) && params.mode.includes("signup")) ? "signup" : "login";
  const returnTo = getSafeReturnTo(Array.isArray(params.returnTo) ? params.returnTo[0] : params.returnTo);
  return (
    <main className="simple-page auth-page">
      <header className="simple-header"><Link href="/">Home</Link><span>Account</span></header>
      <section className="auth-content auth-layout">
        <div className="auth-intro">
          <h1>Your account</h1>
          <p className="simple-copy">Sign in or create an account to keep listening, reading, and sharing with your collection.</p>
        </div>
        <div className="auth-panel">
          <AuthForm initialMode={initialMode} oauthError={Boolean(params.error)} returnTo={returnTo} />
        </div>
      </section>
      <nav className="simple-footer stage-links" aria-label="Account navigation">
        <Link href="/">Home</Link>
        <Link href="/collection">Collection</Link>
      </nav>
    </main>
  );
}