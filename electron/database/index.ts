import Database from 'better-sqlite3';
import { app } from 'electron';
import path from 'node:path';
import fs from 'node:fs';
import { initializeSchema } from './schema';

let db: Database.Database | null = null;

export function getDatabase(): Database.Database {
  if (!db) {
    throw new Error('Database not initialized. Call initDatabase() first.');
  }
  return db;
}

export function initDatabase(): Database.Database {
  if (db) {
    return db;
  }

  // データベースファイルのパスを決定
  const userDataPath = app.getPath('userData');
  const dbPath = path.join(userDataPath, 'pastit.db');

  // ディレクトリが存在することを確認
  const dbDir = path.dirname(dbPath);
  if (!fs.existsSync(dbDir)) {
    fs.mkdirSync(dbDir, { recursive: true });
  }

  // データベース接続
  db = new Database(dbPath);

  // WALモードを有効化（パフォーマンス向上）
  db.pragma('journal_mode = WAL');

  // 外部キー制約を有効化
  db.pragma('foreign_keys = ON');

  // スキーマ初期化
  initializeSchema(db);

  console.log(`Database initialized at: ${dbPath}`);

  return db;
}

export function closeDatabase(): void {
  if (db) {
    db.close();
    db = null;
    console.log('Database closed');
  }
}
