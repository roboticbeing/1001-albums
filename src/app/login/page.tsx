import Link from "next/link";
import { AuthForm } from "@/components/auth-form";

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ error?: string | string[]; mode?: string | string[] }> }) {
  const params = await searchParams;
  const initialMode = params.mode === "signup" || (Array.isArray(params.mode) && params.mode.includes("signup")) ? "signup" : "login";
  return (
    <main className="simple-page auth-page">
      <header className="simple-header"><Link href="/">Home</Link><span>Account</span></header>
      <section className="auth-content">
        <p className="section-label">1001 ALBUMS</p>
        <h1>Your account</h1>
        <p className="simple-copy">Sign in or create an account to manage your collections.</p>
        <AuthForm initialMode={initialMode} oauthError={Boolean(params.error)} />
      </section>
      <nav className="simple-footer stage-links" aria-label="Account navigation">
        <Link href="/">Home</Link>
        <Link href="/collection">Collection</Link>
      </nav>
    </main>
  );
}