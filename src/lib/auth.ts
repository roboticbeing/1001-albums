import { createHash, randomBytes, scryptSync, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { getDatabase, type User } from "@/lib/db";

export const sessionCookieName = "albums_session";

function hashSessionToken(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

export function hashPassword(password: string) {
  const salt = randomBytes(16).toString("hex");
  const hash = scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${hash}`;
}

export function verifyPassword(password: string, storedHash: string) {
  const [salt, expectedHash] = storedHash.split(":");
  if (!salt || !expectedHash) return false;

  const actualHash = scryptSync(password, salt, 64);
  const expectedBuffer = Buffer.from(expectedHash, "hex");
  return expectedBuffer.length === actualHash.length && timingSafeEqual(actualHash, expectedBuffer);
}

export function createSession(userId: number) {
  const token = randomBytes(32).toString("base64url");
  const expiresAt = Date.now() + 60 * 60 * 24 * 30 * 1000;
  getDatabase()
    .prepare("INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)")
    .run(hashSessionToken(token), userId, expiresAt);
  return { token, expiresAt };
}

export function deleteSession(token: string) {
  getDatabase().prepare("DELETE FROM sessions WHERE token_hash = ?").run(hashSessionToken(token));
}

export function getUserWithPassword(username: string) {
  return getDatabase()
    .prepare("SELECT id, username, display_name, password_hash, created_at, username_confirmed, avatar_content_type FROM users WHERE username = ?")
    .get(username) as (User & { password_hash: string }) | undefined;
}

export async function getCurrentUser() {
  const token = (await cookies()).get(sessionCookieName)?.value;
  if (!token) return undefined;

  return getDatabase()
    .prepare(
      `SELECT users.id, users.username, users.display_name, users.created_at, users.username_confirmed, users.avatar_content_type
       FROM sessions JOIN users ON users.id = sessions.user_id
       WHERE sessions.token_hash = ? AND sessions.expires_at > ?`,
    )
    .get(hashSessionToken(token), Date.now()) as User | undefined;
}
