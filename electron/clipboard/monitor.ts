import { clipboard } from 'electron';
import crypto from 'node:crypto';
import { v4 as uuidv4 } from 'uuid';
import { clipboardRepository, settingsRepository, type ContentType, type ClipboardItem } from '../database/repository';
import { saveImage, deleteImage } from '../storage/images';
import { startAppTracking, getLastKnownApp } from './activeApp';

type ClipboardEventHandler = (item: ClipboardItem) => void;

class ClipboardMonitor {
  private intervalId: NodeJS.Timeout | null = null;
  private lastHash: string = '';
  private pollingInterval: number = 500;
  private maxItems: number = 200;
  private onNewItem: ClipboardEventHandler | null = null;

  start(options?: { pollingInterval?: number; maxItems?: number }): void {
    if (this.intervalId) {
      this.stop();
    }

    if (options?.pollingInterval) {
      this.pollingInterval = options.pollingInterval;
    }
    if (options?.maxItems) {
      this.maxItems = options.maxItems;
    }

    // 初期ハッシュを設定（起動時の内容を重複として扱わない）
    this.lastHash = this.computeCurrentHash();

    // アクティブアプリのトラッキングを開始
    startAppTracking();

    this.intervalId = setInterval(() => {
      this.checkClipboard();
    }, this.pollingInterval);
  }

  stop(): void {
    if (this.intervalId) {
      clearInterval(this.intervalId);
      this.intervalId = null;
    }
  }

  setOnNewItem(handler: ClipboardEventHandler): void {
    this.onNewItem = handler;
  }

  setPollingInterval(interval: number): void {
    this.pollingInterval = interval;
    if (this.intervalId) {
      this.stop();
      this.start();
    }
  }

  setMaxItems(max: number): void {
    this.maxItems = max;
  }

  private checkClipboard(): void {
    const hash = this.computeCurrentHash();

    if (hash !== this.lastHash && hash !== '') {
      this.lastHash = hash;

      // 重複チェック
      const existing = clipboardRepository.findByHash(hash);
      if (existing) {
        // 既存のアイテムの最終使用日時を更新
        clipboardRepository.updateLastUsed(existing.id);
        return;
      }

      // 新しいアイテムを作成
      const item = this.createClipboardItem(hash);
      if (item) {
        // 古いアイテムを削除
        clipboardRepository.pruneOldItems(this.maxItems - 1);

        // コールバックを呼び出し
        if (this.onNewItem) {
          this.onNewItem(item);
        }
      }
    }
  }

  private computeCurrentHash(): string {
    const formats = clipboard.availableFormats();
    if (formats.length === 0) return '';

    const data: string[] = [];

    // テキスト
    const text = clipboard.readText();
    if (text) data.push(text);

    // HTML
    const html = clipboard.readHTML();
    if (html) data.push(html);

    // 画像 - フォーマットに画像があるか先にチェック（軽量）
    const hasImage = formats.some(f => f.startsWith('image/'));
    if (hasImage) {
      const image = clipboard.readImage();
      if (!image.isEmpty()) {
        const size = image.getSize();
        // getBitmapの最初の部分だけ使う（toPNG()よりCPU負荷が低い）
        const bitmap = image.getBitmap() as unknown as Buffer;
        data.push(`img:${size.width}x${size.height}:${bitmap.slice(0, 500).toString('hex')}`);
      }
    }

    if (data.length === 0) return '';

    return crypto.createHash('md5').update(data.join('|')).digest('hex');
  }

  private createClipboardItem(hash: string): ClipboardItem | null {
    const formats = clipboard.availableFormats();
    const id = uuidv4();

    let contentType: ContentType = 'text';
    let textContent: string | undefined;
    let htmlContent: string | undefined;
    let rtfContent: Buffer | undefined;
    let imagePath: string | undefined;
    let filePaths: string[] | undefined;
    let originalFilePath: string | undefined;
    let previewText = '';

    // フォーマットを検出して内容を抽出
    const hasHtml = formats.includes('text/html');
    const hasRtf = formats.includes('text/rtf');
    const hasText = formats.includes('text/plain');
    const hasFile = formats.includes('public.file-url') || formats.includes('text/uri-list');

    // ファイルコピーの場合、先に元のファイルパスを取得
    if (hasFile) {
      try {
        // macOSではNSFilenamesPboardTypeから実際のパスを取得
        const filenamesBuffer = clipboard.readBuffer('NSFilenamesPboardType');
        if (filenamesBuffer && filenamesBuffer.length > 0) {
          // plist形式のデータをパース（シンプルなXML）
          const plistStr = filenamesBuffer.toString('utf8');
          const pathMatches = plistStr.match(/<string>([^<]+)<\/string>/g);
          if (pathMatches) {
            const paths = pathMatches
              .map(m => m.replace(/<\/?string>/g, ''))
              .filter(p => p.length > 0 && p.startsWith('/'));
            if (paths.length > 0) {
              originalFilePath = paths[0];
              filePaths = paths;
            }
          }
        }
      } catch (err) {
        console.error('[clipboard] Failed to get file paths:', err);
      }
    }

    // 画像を最優先でチェック（フォーマットに関係なく実際のデータを確認）
    const image = clipboard.readImage();
    if (!image.isEmpty()) {
      contentType = 'image';
      const size = image.getSize();
      previewText = `Image (${size.width}x${size.height})`;

      // 元ファイルが画像の場合はそれを使う（クリップボードの画像データは不完全な場合がある）
      if (originalFilePath && /\.(png|jpg|jpeg|gif|webp|bmp|tiff?)$/i.test(originalFilePath)) {
        imagePath = originalFilePath;
      } else {
        // スクリーンショットやコピーした画像はクリップボードから保存
        imagePath = saveImage(image, id);
      }
      // 画像の場合、filePathsはクリアする（imagePath使うから）
      filePaths = undefined;
    }

    // 画像でなければ他のフォーマットをチェック
    if (!imagePath) {
      if (filePaths && filePaths.length > 0) {
        // ファイルコピー
        contentType = 'file';
        previewText = filePaths.length === 1
          ? filePaths[0].split('/').pop() || 'File'
          : `${filePaths.length} files`;
      } else if (hasHtml) {
        contentType = 'html';
        htmlContent = clipboard.readHTML();
        textContent = clipboard.readText();
        previewText = (textContent || '').slice(0, 200);
      } else if (hasRtf) {
        contentType = 'rtf';
        rtfContent = Buffer.from(clipboard.readRTF());
        textContent = clipboard.readText();
        previewText = (textContent || '').slice(0, 200);
      } else if (hasText) {
        contentType = 'text';
        textContent = clipboard.readText();
        previewText = (textContent || '').slice(0, 200);
      }
    }

    // 何も取得できなかった場合
    if (!textContent && !htmlContent && !rtfContent && !imagePath && (!filePaths || filePaths.length === 0)) {
      return null;
    }

    // データベースに保存
    try {
      const copiedFromApp = getLastKnownApp();

      // 自動シークレット検出: 設定で指定されたアプリからのコピーはシークレットにする
      const settings = settingsRepository.get();
      const isSecretApp = copiedFromApp
        ? settings.secretModeAutoDetectApps.some(
            app => copiedFromApp.toLowerCase().includes(app.toLowerCase())
          )
        : false;

      const item = clipboardRepository.create({
        contentType,
        textContent,
        htmlContent,
        rtfContent,
        imagePath,
        filePaths,
        previewText,
        hash,
        isPinned: false,
        isSecret: isSecretApp,
        copiedFromApp,
        originalFilePath,
      });

      return item;
    } catch (error) {
      console.error('Failed to save clipboard item:', error);
      // 画像を保存した場合は削除
      if (imagePath) {
        deleteImage(imagePath);
      }
      return null;
    }
  }
}

// シングルトンインスタンス
export const clipboardMonitor = new ClipboardMonitor();
