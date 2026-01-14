export type ContentType = 'text' | 'image' | 'html' | 'rtf' | 'file';

export interface Tag {
  id: string;
  name: string;
  color?: string;
  createdAt: string;
}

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
