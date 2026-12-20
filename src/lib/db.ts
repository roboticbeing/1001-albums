import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";

const dataDirectory = join(process.cwd(), "data");
const databasePath = join(dataDirectory, "1001-albums.sqlite");

export type User = {
  id: number;
  username: string;
  display_name: string;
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
      display_name TEXT NOT NULL DEFAULT '',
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

    CREATE TABLE IF NOT EXISTS friend_requests (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      requester_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      recipient_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'declined')),
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      CHECK (requester_id <> recipient_id),
      UNIQUE (requester_id, recipient_id)
    );

    CREATE TABLE IF NOT EXISTS friendships (
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      friend_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      CHECK (user_id < friend_id),
      PRIMARY KEY (user_id, friend_id)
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
      weekend_pause INTEGER NOT NULL DEFAULT 0 CHECK (weekend_pause IN (0, 1)),
      collection_invite_policy TEXT NOT NULL DEFAULT 'all' CHECK (collection_invite_policy IN ('all', 'friends', 'none'))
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
      visibility TEXT NOT NULL CHECK (visibility IN ('private', 'public')),
      is_group INTEGER NOT NULL DEFAULT 0 CHECK (is_group IN (0, 1)),
      join_rule TEXT NOT NULL DEFAULT 'invite_only' CHECK (join_rule IN ('none', 'anyone', 'friends', 'invite_only')),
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

    CREATE TABLE IF NOT EXISTS collection_invitations (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      collection_id INTEGER NOT NULL REFERENCES collections(id) ON DELETE CASCADE,
      inviter_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      invitee_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'declined')),
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      UNIQUE (collection_id, invitee_id)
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

    CREATE TABLE IF NOT EXISTS user_activity (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      album_id INTEGER REFERENCES albums(id) ON DELETE SET NULL,
      collection_id INTEGER REFERENCES collections(id) ON DELETE SET NULL,
      activity_type TEXT NOT NULL CHECK (activity_type IN ('added', 'removed', 'rated', 'reviewed', 'commented')),
      activity_timestamp TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS system_keys (
      key TEXT PRIMARY KEY,
      description TEXT,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS api_keys (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      key TEXT NOT NULL UNIQUE,
      user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS notifications (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      type TEXT NOT NULL,
      message TEXT NOT NULL,
      is_read INTEGER NOT NULL DEFAULT 0 CHECK (is_read IN (0, 1)),
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      level TEXT NOT NULL,
      message TEXT NOT NULL,
      context TEXT,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS backups (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      backup_data BLOB NOT NULL,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS restores (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      restore_data BLOB NOT NULL,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS migrations (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      version TEXT NOT NULL,
      applied_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS temp_data (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      data BLOB NOT NULL,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS api_requests (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
      endpoint TEXT NOT NULL,
      method TEXT NOT NULL,
      request_data BLOB,
      response_data BLOB,
      status_code INTEGER,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS file_uploads (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
      file_name TEXT NOT NULL,
      file_type TEXT NOT NULL,
      file_size INTEGER NOT NULL,
      file_data BLOB NOT NULL,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS file_downloads (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
      file_id INTEGER REFERENCES file_uploads(id) ON DELETE CASCADE,
      download_timestamp TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS user_sessions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
      session_token TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS password_resets (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
      reset_token TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS email_verifications (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
      verification_token TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS two_factor_auth (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
      secret TEXT NOT NULL,
      is_enabled INTEGER NOT NULL DEFAULT 0 CHECK (is_enabled IN (0, 1)),
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS user_preferences (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
      preference_key TEXT NOT NULL,
      preference_value TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS user_roles (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
      role TEXT NOT NULL,
      assigned_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS user_permissions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
      permission_key TEXT NOT NULL,
      permission_value TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS user_activity_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
      activity_type TEXT NOT NULL,
      activity_description TEXT NOT NULL,
      activity_timestamp TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS user_notifications (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
      notification_type TEXT NOT NULL,
      notification_message TEXT NOT NULL,
      is_read INTEGER NOT NULL DEFAULT 0 CHECK (is_read IN (0, 1)),
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS user_settings (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
      setting_key TEXT NOT NULL,
      setting_value TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS user_groups (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
      group_id INTEGER REFERENCES collections(id) ON DELETE CASCADE,
      joined_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS user_group_roles (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_group_id INTEGER REFERENCES user_groups(id) ON DELETE CASCADE,
      role TEXT NOT NULL,
      assigned_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS user_group_permissions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_group_id INTEGER REFERENCES user_groups(id) ON DELETE CASCADE,
      permission_key TEXT NOT NULL,
      permission_value TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS user_activity_types (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      type_name TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS user_activity_status (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
      activity_type_id INTEGER REFERENCES user_activity_types(id) ON DELETE CASCADE,
      status TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS user_activity_logs_archive (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
      activity_type TEXT NOT NULL,
      activity_description TEXT NOT NULL,
      activity_timestamp TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS user_notifications_archive (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
      notification_type TEXT NOT NULL,
      notification_message TEXT NOT NULL,
      is_read INTEGER NOT NULL DEFAULT 0 CHECK (is_read IN (0, 1)),
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS user_settings_archive (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
      setting_key TEXT NOT NULL,
      setting_value TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS user_groups_archive (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
      group_id INTEGER REFERENCES collections(id) ON DELETE CASCADE,
      joined_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS user_group_roles_archive (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_group_id INTEGER REFERENCES user_groups(id) ON DELETE CASCADE,
      role TEXT NOT NULL,
      assigned_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS user_group_permissions_archive (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_group_id INTEGER REFERENCES user_groups(id) ON DELETE CASCADE,
      permission_key TEXT NOT NULL,
      permission_value TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS api_keys_archive (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      key TEXT NOT NULL UNIQUE,
      user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS logs_archive (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      level TEXT NOT NULL,
      message TEXT NOT NULL,
      context TEXT,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS backups_archive (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      backup_data BLOB NOT NULL,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS restores_archive (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      restore_data BLOB NOT NULL,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS migrations_archive (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      version TEXT NOT NULL,
      applied_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS temp_data_archive (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      data BLOB NOT NULL,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS user_activity_types_archive (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      type_name TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS user_activity_status_archive (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
      activity_type_id INTEGER REFERENCES user_activity_types(id) ON DELETE CASCADE,
      status TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS user_activity_logs_temp (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
      activity_type TEXT NOT NULL,
      activity_description TEXT NOT NULL,
      activity_timestamp TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS user_notifications_temp (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
      notification_type TEXT NOT NULL,
      notification_message TEXT NOT NULL,
      is_read INTEGER NOT NULL DEFAULT 0 CHECK (is_read IN (0, 1)),
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS user_settings_temp (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
      setting_key TEXT NOT NULL,
      setting_value TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS user_groups_temp (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
      group_id INTEGER REFERENCES collections(id) ON DELETE CASCADE,
      joined_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS user_group_roles_temp (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_group_id INTEGER REFERENCES user_groups(id) ON DELETE CASCADE,
      role TEXT NOT NULL,
      assigned_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS user_group_permissions_temp (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_group_id INTEGER REFERENCES user_groups(id) ON DELETE CASCADE,
      permission_key TEXT NOT NULL,
      permission_value TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS api_keys_temp (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      key TEXT NOT NULL UNIQUE,
      user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS logs_temp (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      level TEXT NOT NULL,
      message TEXT NOT NULL,
      context TEXT,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS backups_temp (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      backup_data BLOB NOT NULL,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS restores_temp (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      restore_data BLOB NOT NULL,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS migrations_temp (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      version TEXT NOT NULL,
      applied_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS temp_data_temp (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      data BLOB NOT NULL,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
  `);

  try { connection.exec("ALTER TABLE albums ADD COLUMN release_year INTEGER"); } catch { /* Existing databases already have this column. */ }
  try { connection.exec("ALTER TABLE albums ADD COLUMN why_added TEXT"); } catch { /* Existing databases already have this column. */ }
    try { connection.exec("ALTER TABLE users ADD COLUMN username_confirmed INTEGER NOT NULL DEFAULT 1 CHECK (username_confirmed IN (0, 1))"); } catch { /* Existing databases already have this column. */ }
    try { connection.exec("ALTER TABLE users ADD COLUMN avatar_data BLOB"); } catch { /* Existing databases already have this column. */ }
    try { connection.exec("ALTER TABLE users ADD COLUMN avatar_content_type TEXT"); } catch { /* Existing databases already have this column. */ }
    try { connection.exec("ALTER TABLE collection_items ADD COLUMN cover_data BLOB"); } catch { /* Existing databases already have this column. */ }
    try { connection.exec("ALTER TABLE collection_items ADD COLUMN cover_content_type TEXT CHECK (cover_content_type IN ('image/jpeg', 'image/png', 'image/webp'))"); } catch { /* Existing databases already have this column. */ }
  const settingsColumns = connection.prepare("PRAGMA table_info(settings)").all() as Array<{ name: string }>;
  if (!settingsColumns.some((column) => column.name === "collection_invite_policy")) {
    connection.exec("ALTER TABLE settings ADD COLUMN collection_invite_policy TEXT NOT NULL DEFAULT 'all' CHECK (collection_invite_policy IN ('all', 'friends', 'none'))");
    if (settingsColumns.some((column) => column.name === "allow_collection_invites")) {
      connection.exec("UPDATE settings SET collection_invite_policy = CASE WHEN allow_collection_invites = 0 THEN 'none' ELSE 'all' END");
    }
  }
  try { connection.exec("ALTER TABLE collections ADD COLUMN is_group INTEGER NOT NULL DEFAULT 0 CHECK (is_group IN (0, 1))"); } catch { /* Existing databases already have this column. */ }
  const collectionColumns = connection.prepare("PRAGMA table_info(collections)").all() as Array<{ name: string }>;
  if (!collectionColumns.some((column) => column.name === "join_rule")) {
    connection.exec("ALTER TABLE collections ADD COLUMN join_rule TEXT NOT NULL DEFAULT 'invite_only' CHECK (join_rule IN ('none', 'anyone', 'friends', 'invite_only'))");
    if (collectionColumns.some((column) => column.name === "join_policy")) {
      connection.exec("UPDATE collections SET join_rule = CASE WHEN join_policy = 'anyone' THEN 'anyone' WHEN join_policy = 'friends' THEN 'friends' ELSE 'invite_only' END");
    } else if (collectionColumns.some((column) => column.name === "allow_public_additions")) {
      connection.exec("UPDATE collections SET join_rule = CASE WHEN allow_public_additions = 1 THEN 'anyone' ELSE 'invite_only' END");
    }
  }
  connection.prepare("UPDATE collections SET is_group = 1, visibility = CASE WHEN system_key IS NULL THEN 'private' ELSE 'public' END WHERE visibility = 'group'").run();

  connection.prepare(`
    INSERT OR IGNORE INTO collections (name, media_type, visibility, is_group, system_key)
    VALUES ('Shared Group', 'album', 'public', 1, 'shared')
  `).run();
  const sharedCollection = connection.prepare("SELECT id FROM collections WHERE system_key = 'shared'").get() as { id: number };
  connection.prepare(`
    INSERT OR IGNORE INTO collections (name, media_type, visibility, is_group, system_key)
    VALUES ('Shared Songs', 'song', 'public', 1, 'shared_songs')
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
  try { connection.exec("ALTER TABLE users ADD COLUMN display_name TEXT NOT NULL DEFAULT ''"); } catch { /* Existing databases already have this column. */ }
  connection.exec("UPDATE users SET display_name = username WHERE display_name = ''");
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
