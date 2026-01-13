import type Database from 'better-sqlite3';

export const SCHEMA_VERSION = 3;

export function initializeSchema(db: Database.Database): void {
  // クリップボード履歴テーブル
  db.exec(`
    CREATE TABLE IF NOT EXISTS clipboard_items (
      id TEXT PRIMARY KEY,
      content_type TEXT NOT NULL,
      text_content TEXT,
      html_content TEXT,
      rtf_content BLOB,
      image_path TEXT,
      file_paths TEXT,
      preview_text TEXT,
      hash TEXT NOT NULL,
      is_pinned INTEGER DEFAULT 0,
      copied_from_app TEXT,
      created_at TEXT NOT NULL,
      last_used_at TEXT NOT NULL,
      original_file_path TEXT
    )
  `);

  // マイグレーション: original_file_path カラム追加
  try {
    db.exec(`ALTER TABLE clipboard_items ADD COLUMN original_file_path TEXT`);
  } catch {
    // カラムが既に存在する場合は無視
  }

  // マイグレーション: is_secret カラム追加 (v3)
  try {
    db.exec(`ALTER TABLE clipboard_items ADD COLUMN is_secret INTEGER DEFAULT 0`);
  } catch {
    // カラムが既に存在する場合は無視
  }

  // インデックス作成
  db.exec(`
    CREATE INDEX IF NOT EXISTS idx_clipboard_created_at ON clipboard_items(created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_clipboard_pinned ON clipboard_items(is_pinned);
    CREATE INDEX IF NOT EXISTS idx_clipboard_hash ON clipboard_items(hash);
    CREATE INDEX IF NOT EXISTS idx_clipboard_secret ON clipboard_items(is_secret);
  `);

  // タグテーブル
  db.exec(`
    CREATE TABLE IF NOT EXISTS tags (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL UNIQUE,
      color TEXT,
      created_at TEXT NOT NULL
    )
  `);

  // アイテム-タグ関連テーブル
  db.exec(`
    CREATE TABLE IF NOT EXISTS item_tags (
      item_id TEXT NOT NULL,
      tag_id TEXT NOT NULL,
      PRIMARY KEY (item_id, tag_id),
      FOREIGN KEY (item_id) REFERENCES clipboard_items(id) ON DELETE CASCADE,
      FOREIGN KEY (tag_id) REFERENCES tags(id) ON DELETE CASCADE
    )
  `);

  // 設定テーブル
  db.exec(`
    CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    )
  `);

  // スキーマバージョン管理
  db.exec(`
    CREATE TABLE IF NOT EXISTS schema_version (
      version INTEGER PRIMARY KEY
    )
  `);

  // バージョンが存在しない場合は挿入
  const versionExists = db.prepare('SELECT version FROM schema_version LIMIT 1').get();
  if (!versionExists) {
    db.prepare('INSERT INTO schema_version (version) VALUES (?)').run(SCHEMA_VERSION);
  }
}
