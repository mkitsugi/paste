import { app, BrowserWindow, ipcMain, nativeTheme, systemPreferences } from 'electron';
import { exec } from 'node:child_process';
import { promisify } from 'node:util';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import fs from 'node:fs';
import { initDatabase, closeDatabase } from './database/index';
import { clipboardRepository, tagRepository, settingsRepository } from './database/repository';
import { createPanelWindow, togglePanel, hidePanel, getPanelWindow, cleanupInputHook, activatePanel } from './window/panel';
import { registerShortcut, unregisterAllShortcuts, updateShortcut, unregisterPanelShortcuts } from './shortcuts/index';
import { clipboardMonitor } from './clipboard/monitor';
import { pasteItemById } from './clipboard/paste';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

process.env.APP_ROOT = path.join(__dirname, '..');

export const VITE_DEV_SERVER_URL = process.env['VITE_DEV_SERVER_URL'];
export const MAIN_DIST = path.join(process.env.APP_ROOT, 'dist-electron');
export const RENDERER_DIST = path.join(process.env.APP_ROOT, 'dist');

process.env.VITE_PUBLIC = VITE_DEV_SERVER_URL ? path.join(process.env.APP_ROOT, 'public') : RENDERER_DIST;

let mainWindow: BrowserWindow | null = null;

function createMainWindow() {
  mainWindow = new BrowserWindow({
    width: 800,
    height: 600,
    show: false, // バックグラウンドで動作
    webPreferences: {
      preload: path.join(__dirname, 'preload.mjs'),
    },
  });

  // メインウィンドウは非表示のまま
  // デバッグ用に表示する場合はコメントアウト
  // mainWindow.show();

  if (VITE_DEV_SERVER_URL) {
    mainWindow.loadURL(VITE_DEV_SERVER_URL);
  } else {
    mainWindow.loadFile(path.join(RENDERER_DIST, 'index.html'));
  }
}

function setupIpcHandlers() {
  // クリップボード履歴を取得
  ipcMain.handle('clipboard:get-history', (_, args?: { limit?: number; offset?: number }) => {
    return clipboardRepository.getHistory(args?.limit, args?.offset);
  });

  // クリップボード検索
  ipcMain.handle('clipboard:search', (_, args: { query: string }) => {
    return clipboardRepository.search(args.query);
  });

  // ペースト実行
  ipcMain.handle('clipboard:paste', async (_, args: { id: string }) => {
    hidePanel();
    unregisterPanelShortcuts(); // パネルショートカットを解除
    // 少し待ってからペースト（パネルが閉じるのを待つ）
    await new Promise(resolve => setTimeout(resolve, 100));
    return pasteItemById(args.id);
  });

  // アイテム削除
  ipcMain.handle('clipboard:delete', (_, args: { id: string }) => {
    clipboardRepository.delete(args.id);
  });

  // ピン状態トグル
  ipcMain.handle('clipboard:toggle-pin', (_, args: { id: string }) => {
    return clipboardRepository.togglePin(args.id);
  });

  // 履歴クリア
  ipcMain.handle('clipboard:clear-history', () => {
    clipboardRepository.clearHistory();
  });

  // タグ関連
  ipcMain.handle('tags:get-all', () => {
    return tagRepository.getAll();
  });

  ipcMain.handle('tags:create', (_, args: { name: string; color?: string }) => {
    return tagRepository.create(args.name, args.color);
  });

  ipcMain.handle('tags:delete', (_, args: { id: string }) => {
    tagRepository.delete(args.id);
  });

  ipcMain.handle('tags:add-to-item', (_, args: { itemId: string; tagId: string }) => {
    clipboardRepository.addTagToItem(args.itemId, args.tagId);
  });

  ipcMain.handle('tags:remove-from-item', (_, args: { itemId: string; tagId: string }) => {
    clipboardRepository.removeTagFromItem(args.itemId, args.tagId);
  });

  // 設定関連
  ipcMain.handle('settings:get', () => {
    return settingsRepository.get();
  });

  ipcMain.handle('settings:update', (_, updates: Parameters<typeof settingsRepository.update>[0]) => {
    const newSettings = settingsRepository.update(updates);

    // ショートカットが変更された場合は再登録
    if (updates.globalShortcut) {
      updateShortcut(updates.globalShortcut);
    }

    // ポーリング間隔が変更された場合
    if (updates.pollingInterval) {
      clipboardMonitor.setPollingInterval(updates.pollingInterval);
    }

    // 履歴上限が変更された場合
    if (updates.maxHistoryItems) {
      clipboardMonitor.setMaxItems(updates.maxHistoryItems);
    }

    return newSettings;
  });

  // パネル関連
  ipcMain.handle('panel:close', () => {
    hidePanel();
    unregisterPanelShortcuts(); // パネルショートカットを解除
  });

  // パネルをアクティブ化（検索モード用）
  ipcMain.handle('panel:activate', () => {
    activatePanel();
  });

  // テーマ取得
  ipcMain.handle('app:get-theme', () => {
    return nativeTheme.shouldUseDarkColors ? 'dark' : 'light';
  });

  // アプリアイコン取得
  const appIconCache = new Map<string, string | null>();
  const execAsync = promisify(exec);

  async function findAppPath(appName: string): Promise<string | null> {
    // 検索するディレクトリ
    const searchDirs = [
      '/Applications',
      '/System/Applications',
      '/System/Library/CoreServices',  // Finder など
      `${process.env.HOME}/Applications`
    ];

    // まず完全一致を試す
    for (const dir of searchDirs) {
      const exactPath = `${dir}/${appName}.app`;
      try {
        const { stdout } = await execAsync(`test -d "${exactPath}" && echo "${exactPath}"`);
        if (stdout.trim()) return stdout.trim();
      } catch {
        // 存在しない
      }
    }

    // 部分一致で検索（lsとgrepを使用）
    for (const dir of searchDirs) {
      try {
        const { stdout } = await execAsync(
          `ls -1 "${dir}" 2>/dev/null | grep -i "${appName}" | head -1`
        );
        const match = stdout.trim();
        if (match) {
          return `${dir}/${match}`;
        }
      } catch {
        // 見つからない
      }
    }

    return null;
  }

  async function getAppIconFromIcns(appPath: string, appName: string): Promise<string | null> {
    // ユニークな一時ファイル名
    const tempFile = `/tmp/app_icon_${appName.replace(/[^a-zA-Z0-9]/g, '_')}_${Date.now()}.png`;

    try {
      // Info.plistからアイコンファイル名を取得
      const { stdout: iconName } = await execAsync(
        `defaults read "${appPath}/Contents/Info" CFBundleIconFile 2>/dev/null || defaults read "${appPath}/Contents/Info" CFBundleIconName 2>/dev/null`
      );
      let iconFile = iconName.trim();

      // .icns拡張子がなければ追加
      if (!iconFile.endsWith('.icns')) {
        iconFile += '.icns';
      }

      const icnsPath = `${appPath}/Contents/Resources/${iconFile}`;

      // sipsでicnsをpngに変換してbase64エンコード
      await execAsync(
        `sips -s format png "${icnsPath}" --out "${tempFile}" --resampleHeight 64 >/dev/null 2>&1`
      );

      const { stdout: base64 } = await execAsync(`base64 -i "${tempFile}"`);

      // 一時ファイル削除
      await execAsync(`rm -f "${tempFile}"`).catch(() => {});

      if (base64.trim()) {
        return `data:image/png;base64,${base64.trim().replace(/\n/g, '')}`;
      }
    } catch (error) {
      // 一時ファイル削除（エラー時も）
      await execAsync(`rm -f "${tempFile}"`).catch(() => {});
    }
    return null;
  }

  ipcMain.handle('app:get-icon', async (_, args: { appName: string }): Promise<string | null> => {
    const { appName } = args;
    if (!appName) return null;

    // キャッシュチェック
    if (appIconCache.has(appName)) {
      return appIconCache.get(appName) ?? null;
    }

    try {
      const appPath = await findAppPath(appName);

      if (!appPath) {
        appIconCache.set(appName, null);
        return null;
      }

      // .icnsファイルからアイコンを取得
      const dataUrl = await getAppIconFromIcns(appPath, appName);

      if (dataUrl) {
        console.log('[app:get-icon] Got icon for:', appName);
        appIconCache.set(appName, dataUrl);
        return dataUrl;
      }

      // フォールバック: Electron APIを使用
      const icon = await app.getFileIcon(appPath, { size: 'normal' });
      const fallbackDataUrl = icon.toDataURL();
      appIconCache.set(appName, fallbackDataUrl);
      return fallbackDataUrl;
    } catch (error) {
      console.error(`Failed to get icon for ${appName}:`, error);
      appIconCache.set(appName, null);
      return null;
    }
  });
}

function setupThemeListener() {
  nativeTheme.on('updated', () => {
    const theme = nativeTheme.shouldUseDarkColors ? 'dark' : 'light';
    const panel = getPanelWindow();
    if (panel && !panel.isDestroyed()) {
      try {
        panel.webContents.send('theme:changed', theme);
      } catch {
        // ウィンドウが閉じられた場合は無視
      }
    }
  });
}

async function initialize() {
  // データベース初期化
  initDatabase();

  // 設定を読み込み
  const settings = settingsRepository.get();

  // パネルウィンドウを作成
  createPanelWindow({
    preloadPath: path.join(__dirname, 'preload.mjs'),
    devServerUrl: VITE_DEV_SERVER_URL,
    rendererDist: RENDERER_DIST,
    onBlur: () => {
      // パネル外クリック時にパネルを即座に閉じる（アニメーションなし）
      hidePanel(true);
      unregisterPanelShortcuts();
    },
  });

  // グローバルショートカットを登録
  registerShortcut(settings.globalShortcut);

  // クリップボード監視を開始
  clipboardMonitor.setOnNewItem((item) => {
    const panel = getPanelWindow();
    if (panel && !panel.isDestroyed()) {
      try {
        panel.webContents.send('clipboard:new-item', item);
      } catch {
        // ウィンドウが閉じられた場合は無視
      }
    }
  });

  clipboardMonitor.start({
    pollingInterval: settings.pollingInterval,
    maxItems: settings.maxHistoryItems,
  });

  // テーマ変更リスナーを設定
  setupThemeListener();

  // アクセシビリティ権限のチェック（ペースト機能に必要）
  if (process.platform === 'darwin') {
    const trusted = systemPreferences.isTrustedAccessibilityClient(false);
    if (!trusted) {
      console.log('Accessibility permission is required for paste functionality.');
      console.log('Please grant permission in System Preferences > Security & Privacy > Privacy > Accessibility');
    }
  }

  console.log('Pastit initialized successfully');
}

// アプリがバックグラウンドになった時（別アプリがアクティブになった時）
app.on('did-resign-active', () => {
  hidePanel(true);
  unregisterPanelShortcuts();
});

// アプリ終了時のクリーンアップ
app.on('will-quit', () => {
  if (app.isReady()) {
    unregisterAllShortcuts();
  }
  cleanupInputHook();
  clipboardMonitor.stop();
  closeDatabase();
});

app.on('window-all-closed', () => {
  // macOSでは全ウィンドウが閉じてもアプリは終了しない
  if (process.platform !== 'darwin') {
    app.quit();
  }
});


app.on('activate', () => {
  // macOSでDockアイコンがクリックされた時
  if (BrowserWindow.getAllWindows().length === 0) {
    createMainWindow();
  }
});

// 二重起動を防止
const gotTheLock = app.requestSingleInstanceLock();
if (!gotTheLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    // 二重起動時はパネルを表示
    togglePanel();
  });

  app.whenReady().then(async () => {
    // OGP情報を取得するIPC
    type OgpData = { image: string | null; title: string | null };
    const ogpCache = new Map<string, OgpData>();
    ipcMain.handle('ogp:get-data', async (_, args: { url: string }): Promise<OgpData> => {
      const { url } = args;
      const emptyResult: OgpData = { image: null, title: null };
      if (!url) return emptyResult;

      // キャッシュチェック
      if (ogpCache.has(url)) {
        return ogpCache.get(url) ?? emptyResult;
      }

      try {
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), 5000); // 5秒タイムアウト

        const response = await fetch(url, {
          signal: controller.signal,
          headers: {
            'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36',
          },
        });
        clearTimeout(timeoutId);

        if (!response.ok) {
          ogpCache.set(url, emptyResult);
          return emptyResult;
        }

        const html = await response.text();

        // og:image を抽出
        const ogImageMatch = html.match(/<meta[^>]*property=["']og:image["'][^>]*content=["']([^"']+)["']/i)
          || html.match(/<meta[^>]*content=["']([^"']+)["'][^>]*property=["']og:image["']/i);

        // og:title を抽出（なければ通常の<title>タグ）
        const ogTitleMatch = html.match(/<meta[^>]*property=["']og:title["'][^>]*content=["']([^"']+)["']/i)
          || html.match(/<meta[^>]*content=["']([^"']+)["'][^>]*property=["']og:title["']/i)
          || html.match(/<title[^>]*>([^<]+)<\/title>/i);

        let imageUrl: string | null = null;
        if (ogImageMatch && ogImageMatch[1]) {
          imageUrl = ogImageMatch[1];
          // 相対URLを絶対URLに変換
          if (imageUrl.startsWith('//')) {
            imageUrl = 'https:' + imageUrl;
          } else if (imageUrl.startsWith('/')) {
            const urlObj = new URL(url);
            imageUrl = urlObj.origin + imageUrl;
          }
        }

        const title = ogTitleMatch?.[1]?.trim() ?? null;
        const result: OgpData = { image: imageUrl, title };
        ogpCache.set(url, result);
        return result;
      } catch (error) {
        console.error('[ogp:get-data] Failed to fetch OGP:', url, error);
        ogpCache.set(url, emptyResult);
        return emptyResult;
      }
    });

    // 画像ファイルをBase64で取得するIPC
    ipcMain.handle('image:get-base64', (_, args: { imagePath: string }): string | null => {
      console.log('[image:get-base64] Called with args:', args);
      const { imagePath } = args;
      if (!imagePath || !fs.existsSync(imagePath)) {
        console.log('[image:get-base64] File not found:', imagePath);
        return null;
      }
      try {
        console.log('[image:get-base64] Reading file...');
        const data = fs.readFileSync(imagePath);
        console.log('[image:get-base64] File read, size:', data.length);
        const ext = path.extname(imagePath).toLowerCase();
        const mimeTypes: Record<string, string> = {
          '.png': 'image/png',
          '.jpg': 'image/jpeg',
          '.jpeg': 'image/jpeg',
          '.gif': 'image/gif',
          '.webp': 'image/webp',
        };
        const mimeType = mimeTypes[ext] || 'image/png';
        const base64 = data.toString('base64');
        console.log('[image:get-base64] Base64 length:', base64.length);
        const result = `data:${mimeType};base64,${base64}`;
        console.log('[image:get-base64] Returning result, length:', result.length);
        return result;
      } catch (error) {
        console.error('[image:get-base64] Failed to read:', imagePath, error);
        return null;
      }
    });

    setupIpcHandlers();
    createMainWindow();
    await initialize();
  });
}
