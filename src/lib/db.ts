import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";

const dataDirectory = join(process.cwd(), "data");
const databasePath = join(dataDirectory, "1001-albums.sqlite");

export type User = {
  id: number;
  username: string;
  created_at: string;
  username_confirmed: number;
  avatar_content_type: string | null;
};

let database: DatabaseSync | undefined;

function createSchema(connection: DatabaseSync) {
  connection.exec(`
    PRAGMA foreign_keys = ON;

    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT NOT NULL COLLATE NOCASE UNIQUE,
      password_hash TEXT NOT NULL,
        username_confirmed INTEGER NOT NULL DEFAULT 1 CHECK (username_confirmed IN (0, 1)),
      avatar_data BLOB,
      avatar_content_type TEXT CHECK (avatar_content_type IN ('image/jpeg', 'image/png', 'image/webp')),
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS sessions (
      token_hash TEXT PRIMARY KEY,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      expires_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS oauth_accounts (
      provider TEXT NOT NULL CHECK (provider IN ('google', 'spotify')),
      provider_user_id TEXT NOT NULL,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      email TEXT,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      PRIMARY KEY (provider, provider_user_id)
    );

    CREATE TABLE IF NOT EXISTS albums (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      spotify_id TEXT UNIQUE,
      title TEXT NOT NULL,
      artist TEXT NOT NULL,
      cover_url TEXT,
      spotify_url TEXT,
      added_by INTEGER REFERENCES users(id),
      release_year INTEGER,
      why_added TEXT,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS ratings (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      album_id INTEGER NOT NULL REFERENCES albums(id) ON DELETE CASCADE,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      score REAL NOT NULL CHECK (score >= 1 AND score <= 5 AND score * 2 = CAST(score * 2 AS INTEGER)),
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      UNIQUE(album_id, user_id)
    );

    CREATE TABLE IF NOT EXISTS reviews (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      album_id INTEGER NOT NULL REFERENCES albums(id) ON DELETE CASCADE,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      body TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      UNIQUE(album_id, user_id)
    );

    CREATE TABLE IF NOT EXISTS comments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      review_id INTEGER NOT NULL REFERENCES reviews(id) ON DELETE CASCADE,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      body TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS settings (
      user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
      weekend_pause INTEGER NOT NULL DEFAULT 0 CHECK (weekend_pause IN (0, 1))
    );

    CREATE TABLE IF NOT EXISTS daily_albums (
      day TEXT PRIMARY KEY,
      album_id INTEGER NOT NULL REFERENCES albums(id),
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS collections (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      media_type TEXT NOT NULL,
      visibility TEXT NOT NULL CHECK (visibility IN ('private', 'public', 'group')),
      owner_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
      system_key TEXT UNIQUE,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS collection_members (
      collection_id INTEGER NOT NULL REFERENCES collections(id) ON DELETE CASCADE,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      role TEXT NOT NULL CHECK (role IN ('owner', 'member')),
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      PRIMARY KEY (collection_id, user_id)
    );

    CREATE TABLE IF NOT EXISTS collection_invite_links (
      token_hash TEXT PRIMARY KEY,
      collection_id INTEGER NOT NULL REFERENCES collections(id) ON DELETE CASCADE,
      created_by INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS collection_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      collection_id INTEGER NOT NULL REFERENCES collections(id) ON DELETE CASCADE,
      provider_item_id TEXT,
      title TEXT NOT NULL,
      creator TEXT NOT NULL,
      release_year INTEGER,
      cover_url TEXT,
      external_url TEXT,
      cover_data BLOB,
      cover_content_type TEXT CHECK (cover_content_type IN ('image/jpeg', 'image/png', 'image/webp')),
      added_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
      why_added TEXT,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      UNIQUE (collection_id, provider_item_id)
    );

    CREATE TABLE IF NOT EXISTS collection_daily_items (
      collection_id INTEGER NOT NULL REFERENCES collections(id) ON DELETE CASCADE,
      day TEXT NOT NULL,
      item_id INTEGER NOT NULL REFERENCES collection_items(id) ON DELETE CASCADE,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      PRIMARY KEY (collection_id, day),
      UNIQUE (collection_id, item_id)
    );

    CREATE TABLE IF NOT EXISTS collection_diary_status (
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      collection_id INTEGER NOT NULL REFERENCES collections(id) ON DELETE CASCADE,
      day TEXT NOT NULL,
      item_id INTEGER NOT NULL REFERENCES collection_items(id) ON DELETE CASCADE,
      status TEXT NOT NULL CHECK (status IN ('done', 'unfinished')),
      updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      PRIMARY KEY (user_id, collection_id, day, item_id)
    );

    CREATE TABLE IF NOT EXISTS collection_ratings (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      item_id INTEGER NOT NULL REFERENCES collection_items(id) ON DELETE CASCADE,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      score REAL NOT NULL CHECK (score >= 1 AND score <= 5 AND score * 2 = CAST(score * 2 AS INTEGER)),
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      UNIQUE (item_id, user_id)
    );

    CREATE TABLE IF NOT EXISTS collection_reviews (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      item_id INTEGER NOT NULL REFERENCES collection_items(id) ON DELETE CASCADE,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      body TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      UNIQUE (item_id, user_id)
    );

    CREATE TABLE IF NOT EXISTS collection_comments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      review_id INTEGER NOT NULL REFERENCES collection_reviews(id) ON DELETE CASCADE,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      body TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
  `);

  try { connection.exec("ALTER TABLE albums ADD COLUMN release_year INTEGER"); } catch { /* Existing databases already have this column. */ }
  try { connection.exec("ALTER TABLE albums ADD COLUMN why_added TEXT"); } catch { /* Existing databases already have this column. */ }
    try { connection.exec("ALTER TABLE users ADD COLUMN username_confirmed INTEGER NOT NULL DEFAULT 1 CHECK (username_confirmed IN (0, 1))"); } catch { /* Existing databases already have this column. */ }
    try { connection.exec("ALTER TABLE users ADD COLUMN avatar_data BLOB"); } catch { /* Existing databases already have this column. */ }
    try { connection.exec("ALTER TABLE users ADD COLUMN avatar_content_type TEXT"); } catch { /* Existing databases already have this column. */ }
    try { connection.exec("ALTER TABLE collection_items ADD COLUMN cover_data BLOB"); } catch { /* Existing databases already have this column. */ }
    try { connection.exec("ALTER TABLE collection_items ADD COLUMN cover_content_type TEXT CHECK (cover_content_type IN ('image/jpeg', 'image/png', 'image/webp'))"); } catch { /* Existing databases already have this column. */ }

  connection.prepare(`
    INSERT OR IGNORE INTO collections (name, media_type, visibility, system_key)
    VALUES ('Shared Group', 'album', 'group', 'shared')
  `).run();
  const sharedCollection = connection.prepare("SELECT id FROM collections WHERE system_key = 'shared'").get() as { id: number };
  connection.prepare(`
    INSERT OR IGNORE INTO collections (name, media_type, visibility, system_key)
    VALUES ('Shared Songs', 'song', 'group', 'shared_songs')
  `).run();
  const sharedSongsCollection = connection.prepare("SELECT id FROM collections WHERE system_key = 'shared_songs'").get() as { id: number };
  connection.prepare(`
    INSERT OR IGNORE INTO collection_items (id, collection_id, provider_item_id, title, creator, release_year, cover_url, external_url, added_by, why_added, created_at)
    SELECT id, ?, spotify_id, title, artist, release_year, cover_url, spotify_url, added_by, why_added, created_at FROM albums
  `).run(sharedCollection.id);
  connection.prepare(`
    INSERT OR IGNORE INTO collection_members (collection_id, user_id, role)
    SELECT ?, id, 'member' FROM users
  `).run(sharedCollection.id);
  connection.prepare(`
    INSERT OR IGNORE INTO collection_members (collection_id, user_id, role)
    SELECT ?, id, 'member' FROM users
  `).run(sharedSongsCollection.id);
  connection.prepare(`
    INSERT OR IGNORE INTO collection_daily_items (collection_id, day, item_id, created_at)
    SELECT ?, day, album_id, created_at FROM daily_albums
  `).run(sharedCollection.id);
  connection.prepare(`
    INSERT OR IGNORE INTO collection_ratings (id, item_id, user_id, score, created_at, updated_at)
    SELECT id, album_id, user_id, score, created_at, updated_at FROM ratings
  `).run();
  connection.prepare(`
    INSERT OR IGNORE INTO collection_reviews (id, item_id, user_id, body, created_at, updated_at)
    SELECT id, album_id, user_id, body, created_at, updated_at FROM reviews
  `).run();
  connection.prepare(`
    INSERT OR IGNORE INTO collection_comments (id, review_id, user_id, body, created_at, updated_at)
    SELECT id, review_id, user_id, body, created_at, updated_at FROM comments
  `).run();
}

export function getDatabase() {
  if (!database) {
    mkdirSync(dataDirectory, { recursive: true });
    database = new DatabaseSync(databasePath);
    createSchema(database);
  }

  return database;
}

export function getSharedCollectionId() {
  return (getDatabase().prepare("SELECT id FROM collections WHERE system_key = 'shared'").get() as { id: number }).id;
}

export function getSharedSongsCollectionId() {
  return (getDatabase().prepare("SELECT id FROM collections WHERE system_key = 'shared_songs'").get() as { id: number }).id;
}
