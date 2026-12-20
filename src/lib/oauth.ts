import { randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { createSession, hashPassword, sessionCookieName } from "@/lib/auth";
import { getDatabase } from "@/lib/db";
import { getSafeReturnTo } from "@/lib/redirect";

export type OAuthProvider = "google" | "spotify";

type ProviderIdentity = { id: string; email: string | null; displayName: string | null };

const providerConfig = {
  google: {
    authorizationUrl: "https://accounts.google.com/o/oauth2/v2/auth",
    tokenUrl: "https://oauth2.googleapis.com/token",
    profileUrl: "https://openidconnect.googleapis.com/v1/userinfo",
    scopes: "openid email profile",
  },
  spotify: {
    authorizationUrl: "https://accounts.spotify.com/authorize",
    tokenUrl: "https://accounts.spotify.com/api/token",
    profileUrl: "https://api.spotify.com/v1/me",
    scopes: "user-read-email user-read-private",
  },
} satisfies Record<OAuthProvider, { authorizationUrl: string; tokenUrl: string; profileUrl: string; scopes: string }>;

function getBaseUrl(request: Request, provider: OAuthProvider) {
  const requestOrigin = new URL(request.url).origin;
  const configuredOrigin = provider === "spotify" ? process.env.SPOTIFY_AUTH_BASE_URL : process.env.AUTH_BASE_URL;
  if (configuredOrigin) return configuredOrigin.replace(/\/$/, "");
  if (provider === "spotify") return requestOrigin.replace(/^http:\/\/localhost(?=:|$)/, "http://127.0.0.1");
  return requestOrigin;
}

function getCallbackUrl(baseUrl: string, provider: OAuthProvider) {
  return `${baseUrl}/api/auth/${provider}/callback`;
}

function createUsername(database: ReturnType<typeof getDatabase>, provider: OAuthProvider, identity: ProviderIdentity) {
  const source = identity.displayName || identity.email?.split("@")[0] || `${provider}_user`;
  const normalized = source.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9_]+/g, "_").replace(/^_+|_+$/g, "");
  const base = normalized.length >= 3 ? normalized.slice(0, 24) : `${provider}_user`;

  for (let suffix = 1; suffix < 10_000; suffix += 1) {
    const suffixText = suffix === 1 ? "" : `_${suffix}`;
    const username = `${base.slice(0, 24 - suffixText.length)}${suffixText}`;
    const exists = database.prepare("SELECT id FROM users WHERE username = ?").get(username);
    if (!exists) return username;
  }

  throw new Error("Could not create a unique username.");
}

function findOrCreateUser(provider: OAuthProvider, identity: ProviderIdentity) {
  const database = getDatabase();
  const existing = database.prepare(`
    SELECT users.id, users.username, users.username_confirmed
    FROM oauth_accounts JOIN users ON users.id = oauth_accounts.user_id
    WHERE oauth_accounts.provider = ? AND oauth_accounts.provider_user_id = ?
  `).get(provider, identity.id) as { id: number; username: string; username_confirmed: number } | undefined;
  if (existing) return existing;

  const username = createUsername(database, provider, identity);
  const displayName = (identity.displayName || identity.email?.split("@")[0] || username).trim().slice(0, 50);
  const result = database.prepare("INSERT INTO users (username, display_name, password_hash, username_confirmed) VALUES (?, ?, ?, 0)")
    .run(username, displayName || username, hashPassword(randomBytes(32).toString("base64url")));
  const userId = Number(result.lastInsertRowid);
  database.prepare("INSERT INTO oauth_accounts (provider, provider_user_id, user_id, email) VALUES (?, ?, ?, ?)")
    .run(provider, identity.id, userId, identity.email);
  return { id: userId, username, username_confirmed: 0 };
}

export async function startOAuth(request: Request, provider: OAuthProvider) {
  const baseUrl = getBaseUrl(request, provider);
  const requestUrl = new URL(request.url);
  const returnTo = getSafeReturnTo(requestUrl.searchParams.get("returnTo"));
  if (provider === "spotify" && requestUrl.origin !== baseUrl) {
    const canonicalUrl = new URL(request.url);
    const spotifyOrigin = new URL(baseUrl);
    canonicalUrl.protocol = spotifyOrigin.protocol;
    canonicalUrl.host = spotifyOrigin.host;
    return NextResponse.redirect(canonicalUrl);
  }
  const clientId = process.env[provider === "google" ? "GOOGLE_CLIENT_ID" : "SPOTIFY_CLIENT_ID"];
  const clientSecret = process.env[provider === "google" ? "GOOGLE_CLIENT_SECRET" : "SPOTIFY_CLIENT_SECRET"];
  if (!clientId || !clientSecret) {
    const loginUrl = new URL("/login", baseUrl);
    loginUrl.searchParams.set("error", "oauth_config");
    loginUrl.searchParams.set("returnTo", returnTo);
    return NextResponse.redirect(loginUrl);
  }

  const state = randomBytes(32).toString("base64url");
  const callbackUrl = getCallbackUrl(baseUrl, provider);
  const authorizationUrl = new URL(providerConfig[provider].authorizationUrl);
  authorizationUrl.search = new URLSearchParams({
    client_id: clientId,
    redirect_uri: callbackUrl,
    response_type: "code",
    scope: providerConfig[provider].scopes,
    state,
    ...(provider === "google" ? { prompt: "select_account" } : {}),
  }).toString();

  const cookieStore = await cookies();
  const cookieOptions = {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    maxAge: 600,
    path: "/",
  } as const;
  cookieStore.set(`${provider}_oauth_state`, state, cookieOptions);
  cookieStore.set(`${provider}_oauth_return_to`, returnTo, cookieOptions);
  return NextResponse.redirect(authorizationUrl);
}

export async function finishOAuth(request: Request, provider: OAuthProvider) {
  const baseUrl = getBaseUrl(request, provider);
  const loginUrl = new URL("/login", baseUrl);
  const cookieStore = await cookies();
  const stateCookie = `${provider}_oauth_state`;
  const returnToCookie = `${provider}_oauth_return_to`;
  const storedState = cookieStore.get(stateCookie)?.value;
  const returnTo = getSafeReturnTo(cookieStore.get(returnToCookie)?.value);
  const callbackUrl = new URL(request.url);
  const state = callbackUrl.searchParams.get("state");
  cookieStore.delete(stateCookie);
  cookieStore.delete(returnToCookie);
  loginUrl.searchParams.set("returnTo", returnTo);

  if (callbackUrl.searchParams.has("error") || !state || state !== storedState) {
    loginUrl.searchParams.set("error", "oauth");
    return NextResponse.redirect(loginUrl);
  }

  const code = callbackUrl.searchParams.get("code");
  const clientId = process.env[provider === "google" ? "GOOGLE_CLIENT_ID" : "SPOTIFY_CLIENT_ID"];
  const clientSecret = process.env[provider === "google" ? "GOOGLE_CLIENT_SECRET" : "SPOTIFY_CLIENT_SECRET"];
  if (!code || !clientId || !clientSecret) {
    loginUrl.searchParams.set("error", "oauth");
    return NextResponse.redirect(loginUrl);
  }

  try {
    const redirectUri = getCallbackUrl(baseUrl, provider);
    const tokenBody = new URLSearchParams({ code, redirect_uri: redirectUri, grant_type: "authorization_code" });
    const tokenHeaders: HeadersInit = { "Content-Type": "application/x-www-form-urlencoded" };
    if (provider === "google") {
      tokenBody.set("client_id", clientId);
      tokenBody.set("client_secret", clientSecret);
    } else {
      tokenHeaders.Authorization = `Basic ${Buffer.from(`${clientId}:${clientSecret}`).toString("base64")}`;
    }

    const tokenResponse = await fetch(providerConfig[provider].tokenUrl, { method: "POST", headers: tokenHeaders, body: tokenBody, cache: "no-store" });
    if (!tokenResponse.ok) throw new Error("OAuth token exchange failed.");
    const token = await tokenResponse.json() as { access_token?: string };
    if (!token.access_token) throw new Error("OAuth response did not include an access token.");

    const profileResponse = await fetch(providerConfig[provider].profileUrl, { headers: { Authorization: `Bearer ${token.access_token}` }, cache: "no-store" });
    if (!profileResponse.ok) throw new Error("Could not retrieve the provider profile.");

    let identity: ProviderIdentity;
    if (provider === "google") {
      const profile = await profileResponse.json() as { sub?: string; email?: string; email_verified?: boolean; name?: string };
      if (!profile.sub || !profile.email || !profile.email_verified) throw new Error("Google did not return a verified email.");
      identity = { id: profile.sub, email: profile.email, displayName: profile.name ?? profile.email.split("@")[0] };
    } else {
      const profile = await profileResponse.json() as { id?: string; email?: string; display_name?: string };
      if (!profile.id) throw new Error("Spotify did not return a user ID.");
      identity = { id: profile.id, email: profile.email ?? null, displayName: profile.display_name ?? profile.email?.split("@")[0] ?? null };
    }

    const user = findOrCreateUser(provider, identity);
    const session = createSession(user.id);
    cookieStore.set(sessionCookieName, session.token, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      maxAge: 60 * 60 * 24 * 30,
      path: "/",
    });
    const destination = user.username_confirmed ? returnTo : `/profile/setup?returnTo=${encodeURIComponent(returnTo)}`;
    return NextResponse.redirect(new URL(destination, baseUrl));
  } catch {
    loginUrl.searchParams.set("error", "oauth");
    return NextResponse.redirect(loginUrl);
  }
}