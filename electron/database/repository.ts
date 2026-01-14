import { getDatabase } from './index';
import { v4 as uuidv4 } from 'uuid';

// 型定義
export type ContentType = 'text' | 'image' | 'html' | 'rtf' | 'file';

export interface ClipboardItem {
  id: string;
  contentType: ContentType;
  textContent?: string;
  htmlContent?: string;
  rtfContent?: Buffer;
  imagePath?: string;
  filePaths?: string[];
  previewText: string;
  hash: string;
  isPinned: boolean;
  isSecret: boolean;
  copiedFromApp?: string;
  createdAt: string;
  lastUsedAt: string;
  tags: Tag[];
  originalFilePath?: string;
}

export interface Tag {
  id: string;
  name: string;
  color?: string;
  createdAt: string;
}

export interface Settings {
  globalShortcut: string;
  autoStart: boolean;
  maxHistoryItems: number;
  pollingInterval: number;
  theme: 'system' | 'light' | 'dark';
  secretModeSessionTimeout: number;
  secretModeAutoDetectApps: string[];
  language: 'system' | 'ja' | 'en';
}

// DBの行からClipboardItemへの変換
function rowToClipboardItem(row: any, tags: Tag[] = []): ClipboardItem {
  return {
    id: row.id,
    contentType: row.content_type as ContentType,
    textContent: row.text_content || undefined,
    htmlContent: row.html_content || undefined,
    rtfContent: row.rtf_content ? Buffer.from(row.rtf_content) : undefined,
    imagePath: row.image_path || undefined,
    filePaths: row.file_paths ? JSON.parse(row.file_paths) : undefined,
    previewText: row.preview_text || '',
    hash: row.hash,
    isPinned: row.is_pinned === 1,
    isSecret: row.is_secret === 1,
    copiedFromApp: row.copied_from_app || undefined,
    createdAt: row.created_at,
    lastUsedAt: row.last_used_at,
    tags,
    originalFilePath: row.original_file_path || undefined,
  };
}

// ClipboardItem Repository
export const clipboardRepository = {
  // 履歴を取得（シークレット除外）
  getHistory(limit: number = 200, offset: number = 0): ClipboardItem[] {
    const db = getDatabase();
    const rows = db.prepare(`
      SELECT * FROM clipboard_items
      WHERE is_secret = 0
      ORDER BY is_pinned DESC, last_used_at DESC
      LIMIT ? OFFSET ?
    `).all(limit, offset) as any[];

    return rows.map(row => {
      const tags = this.getTagsForItem(row.id);
      return rowToClipboardItem(row, tags);
    });
  },

  // シークレット履歴を取得
  getSecretHistory(limit: number = 200, offset: number = 0): ClipboardItem[] {
    const db = getDatabase();
    const rows = db.prepare(`
      SELECT * FROM clipboard_items
      WHERE is_secret = 1
      ORDER BY is_pinned DESC, last_used_at DESC
      LIMIT ? OFFSET ?
    `).all(limit, offset) as any[];

    return rows.map(row => {
      const tags = this.getTagsForItem(row.id);
      return rowToClipboardItem(row, tags);
    });
  },

  // 検索（シークレット除外）
  search(query: string): ClipboardItem[] {
    const db = getDatabase();
    const searchPattern = `%${query}%`;
    const rows = db.prepare(`
      SELECT * FROM clipboard_items
      WHERE preview_text LIKE ? AND is_secret = 0
      ORDER BY is_pinned DESC, last_used_at DESC
    `).all(searchPattern) as any[];

    return rows.map(row => {
      const tags = this.getTagsForItem(row.id);
      return rowToClipboardItem(row, tags);
    });
  },

  // シークレット検索
  searchSecret(query: string): ClipboardItem[] {
    const db = getDatabase();
    const searchPattern = `%${query}%`;
    const rows = db.prepare(`
      SELECT * FROM clipboard_items
      WHERE preview_text LIKE ? AND is_secret = 1
      ORDER BY is_pinned DESC, last_used_at DESC
    `).all(searchPattern) as any[];

    return rows.map(row => {
      const tags = this.getTagsForItem(row.id);
      return rowToClipboardItem(row, tags);
    });
  },

  // IDで取得
  getById(id: string): ClipboardItem | null {
    const db = getDatabase();
    const row = db.prepare('SELECT * FROM clipboard_items WHERE id = ?').get(id) as any;
    if (!row) return null;

    const tags = this.getTagsForItem(id);
    return rowToClipboardItem(row, tags);
  },

  // ハッシュで検索（重複チェック用）
  findByHash(hash: string): ClipboardItem | null {
    const db = getDatabase();
    const row = db.prepare('SELECT * FROM clipboard_items WHERE hash = ?').get(hash) as any;
    if (!row) return null;

    const tags = this.getTagsForItem(row.id);
    return rowToClipboardItem(row, tags);
  },

  // 新規作成
  create(item: Omit<ClipboardItem, 'id' | 'createdAt' | 'lastUsedAt' | 'tags'>): ClipboardItem {
    const db = getDatabase();
    const id = uuidv4();
    const now = new Date().toISOString();

    db.prepare(`
      INSERT INTO clipboard_items (
        id, content_type, text_content, html_content, rtf_content,
        image_path, file_paths, preview_text, hash, is_pinned, is_secret,
        copied_from_app, created_at, last_used_at, original_file_path
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      id,
      item.contentType,
      item.textContent || null,
      item.htmlContent || null,
      item.rtfContent || null,
      item.imagePath || null,
      item.filePaths ? JSON.stringify(item.filePaths) : null,
      item.previewText,
      item.hash,
      item.isPinned ? 1 : 0,
      item.isSecret ? 1 : 0,
      item.copiedFromApp || null,
      now,
      now,
      item.originalFilePath || null
    );

    return {
      ...item,
      id,
      createdAt: now,
      lastUsedAt: now,
      tags: [],
    };
  },

  // 最終使用日時を更新
  updateLastUsed(id: string): void {
    const db = getDatabase();
    const now = new Date().toISOString();
    db.prepare('UPDATE clipboard_items SET last_used_at = ? WHERE id = ?').run(now, id);
  },

  // ピン状態を切り替え
  togglePin(id: string): ClipboardItem | null {
    const db = getDatabase();
    const item = this.getById(id);
    if (!item) return null;

    const newPinned = item.isPinned ? 0 : 1;
    db.prepare('UPDATE clipboard_items SET is_pinned = ? WHERE id = ?').run(newPinned, id);

    return { ...item, isPinned: !item.isPinned };
  },

  // シークレット状態を切り替え
  toggleSecret(id: string): ClipboardItem | null {
    const db = getDatabase();
    const item = this.getById(id);
    if (!item) return null;

    const newSecret = item.isSecret ? 0 : 1;
    db.prepare('UPDATE clipboard_items SET is_secret = ? WHERE id = ?').run(newSecret, id);

    return { ...item, isSecret: !item.isSecret };
  },

  // 削除
  delete(id: string): void {
    const db = getDatabase();
    db.prepare('DELETE FROM clipboard_items WHERE id = ?').run(id);
  },

  // 古いアイテムを削除（ピン以外）
  pruneOldItems(maxItems: number): void {
    const db = getDatabase();
    db.prepare(`
      DELETE FROM clipboard_items
      WHERE id IN (
        SELECT id FROM clipboard_items
        WHERE is_pinned = 0
        ORDER BY last_used_at DESC
        LIMIT -1 OFFSET ?
      )
    `).run(maxItems);
  },

  // 全履歴をクリア（ピン以外、シークレット除外）
  clearHistory(): void {
    const db = getDatabase();
    db.prepare('DELETE FROM clipboard_items WHERE is_pinned = 0 AND is_secret = 0').run();
  },

  // シークレットを含む全履歴をクリア（ピン以外）
  clearAllHistory(): void {
    const db = getDatabase();
    db.prepare('DELETE FROM clipboard_items WHERE is_pinned = 0').run();
  },

  // アイテムのタグを取得
  getTagsForItem(itemId: string): Tag[] {
    const db = getDatabase();
    const rows = db.prepare(`
      SELECT t.* FROM tags t
      JOIN item_tags it ON t.id = it.tag_id
      WHERE it.item_id = ?
    `).all(itemId) as any[];

    return rows.map(row => ({
      id: row.id,
      name: row.name,
      color: row.color || undefined,
      createdAt: row.created_at,
    }));
  },

  // アイテムにタグを追加
  addTagToItem(itemId: string, tagId: string): void {
    const db = getDatabase();
    db.prepare('INSERT OR IGNORE INTO item_tags (item_id, tag_id) VALUES (?, ?)').run(itemId, tagId);
  },

  // アイテムからタグを削除
  removeTagFromItem(itemId: string, tagId: string): void {
    const db = getDatabase();
    db.prepare('DELETE FROM item_tags WHERE item_id = ? AND tag_id = ?').run(itemId, tagId);
  },
};

// Tag Repository
export const tagRepository = {
  // 全タグを取得
  getAll(): Tag[] {
    const db = getDatabase();
    const rows = db.prepare('SELECT * FROM tags ORDER BY name').all() as any[];

    return rows.map(row => ({
      id: row.id,
      name: row.name,
      color: row.color || undefined,
      createdAt: row.created_at,
    }));
  },

  // タグを作成
  create(name: string, color?: string): Tag {
    const db = getDatabase();
    const id = uuidv4();
    const now = new Date().toISOString();

    db.prepare('INSERT INTO tags (id, name, color, created_at) VALUES (?, ?, ?, ?)').run(
      id,
      name,
      color || null,
      now
    );

    return { id, name, color, createdAt: now };
  },

  // タグを削除
  delete(id: string): void {
    const db = getDatabase();
    db.prepare('DELETE FROM tags WHERE id = ?').run(id);
  },
};

// Settings Repository
export const settingsRepository = {
  // デフォルト設定
  defaults: {
    globalShortcut: 'F1',
    autoStart: true,
    maxHistoryItems: 200,
    pollingInterval: 200,
    theme: 'system' as const,
    secretModeSessionTimeout: 300000, // 5分
    secretModeAutoDetectApps: ['1Password', 'Bitwarden', 'LastPass', 'Dashlane', 'KeePassXC'],
    language: 'system' as const,
  },

  // 設定を取得
  get(): Settings {
    const db = getDatabase();
    const rows = db.prepare('SELECT key, value FROM settings').all() as any[];

    const settings: Settings = { ...this.defaults };

    for (const row of rows) {
      switch (row.key) {
        case 'globalShortcut':
          settings.globalShortcut = row.value;
          break;
        case 'autoStart':
          settings.autoStart = row.value === 'true';
          break;
        case 'maxHistoryItems':
          settings.maxHistoryItems = parseInt(row.value, 10);
          break;
        case 'pollingInterval':
          settings.pollingInterval = parseInt(row.value, 10);
          break;
        case 'theme':
          settings.theme = row.value as Settings['theme'];
          break;
        case 'secretModeSessionTimeout':
          settings.secretModeSessionTimeout = parseInt(row.value, 10);
          break;
        case 'secretModeAutoDetectApps':
          try {
            settings.secretModeAutoDetectApps = JSON.parse(row.value);
          } catch {
            settings.secretModeAutoDetectApps = this.defaults.secretModeAutoDetectApps;
          }
          break;
        case 'language':
          settings.language = row.value as Settings['language'];
          break;
      }
    }

    return settings;
  },

  // 設定を更新
  update(updates: Partial<Settings>): Settings {
    const db = getDatabase();
    const upsert = db.prepare(`
      INSERT INTO settings (key, value) VALUES (?, ?)
      ON CONFLICT(key) DO UPDATE SET value = excluded.value
    `);

    const updateMany = db.transaction((entries: [string, string][]) => {
      for (const [key, value] of entries) {
        upsert.run(key, value);
      }
    });

    const entries: [string, string][] = [];
    if (updates.globalShortcut !== undefined) {
      entries.push(['globalShortcut', updates.globalShortcut]);
    }
    if (updates.autoStart !== undefined) {
      entries.push(['autoStart', String(updates.autoStart)]);
    }
    if (updates.maxHistoryItems !== undefined) {
      entries.push(['maxHistoryItems', String(updates.maxHistoryItems)]);
    }
    if (updates.pollingInterval !== undefined) {
      entries.push(['pollingInterval', String(updates.pollingInterval)]);
    }
    if (updates.theme !== undefined) {
      entries.push(['theme', updates.theme]);
    }
    if (updates.secretModeSessionTimeout !== undefined) {
      entries.push(['secretModeSessionTimeout', String(updates.secretModeSessionTimeout)]);
    }
    if (updates.secretModeAutoDetectApps !== undefined) {
      entries.push(['secretModeAutoDetectApps', JSON.stringify(updates.secretModeAutoDetectApps)]);
    }
    if (updates.language !== undefined) {
      entries.push(['language', updates.language]);
    }

    updateMany(entries);

    return this.get();
  },
};
