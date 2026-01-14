import { app, BrowserWindow, ipcMain, nativeTheme, systemPreferences, shell } from 'electron';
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
import { createTray, destroyTray, rebuildTrayMenu } from './tray/index';
import { initSettingsWindow, showSettingsWindow } from './window/settings';
import { pasteItemById, copyToClipboard } from './clipboard/paste';
import { initMainI18n, t, changeLanguage } from './i18n/index';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

process.env.APP_ROOT = path.join(__dirname, '..');

export const VITE_DEV_SERVER_URL = process.env['VITE_DEV_SERVER_URL'];
export const MAIN_DIST = path.join(process.env.APP_ROOT, 'dist-electron');
export const RENDERER_DIST = path.join(process.env.APP_ROOT, 'dist');

process.env.VITE_PUBLIC = VITE_DEV_SERVER_URL ? path.join(process.env.APP_ROOT, 'public') : RENDERER_DIST;

let mainWindow: BrowserWindow | null = null;

// シークレットモード認証セッション
let secretModeSessionExpiry: number | null = null;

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

  // コピー実行（パネルを閉じずにクリップボードにコピーのみ）
  ipcMain.handle('clipboard:copy', (_, args: { id: string }) => {
    const item = clipboardRepository.getById(args.id);
    if (!item) {
      return false;
    }
    copyToClipboard(item);
    clipboardRepository.updateLastUsed(args.id);
    return true;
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
  ipcMain.handle('clipboard:clear-history', (_, args?: { includeSecret?: boolean }) => {
    if (args?.includeSecret) {
      clipboardRepository.clearAllHistory();
    } else {
      clipboardRepository.clearHistory();
    }
  });

  // シークレット履歴を取得
  ipcMain.handle('clipboard:get-secret-history', (_, args?: { limit?: number; offset?: number }) => {
    return clipboardRepository.getSecretHistory(args?.limit, args?.offset);
  });

  // シークレット検索
  ipcMain.handle('clipboard:search-secret', (_, args: { query: string }) => {
    return clipboardRepository.searchSecret(args.query);
  });

  // シークレット状態トグル
  ipcMain.handle('clipboard:toggle-secret', (_, args: { id: string }) => {
    return clipboardRepository.toggleSecret(args.id);
  });

  // Touch ID / システムパスワード認証
  ipcMain.handle('auth:prompt-touchid', async (): Promise<{ success: boolean; error?: string }> => {
    try {
      await systemPreferences.promptTouchID(t('auth.touchIdPrompt'));
      return { success: true };
    } catch (error) {
      return { success: false, error: (error as Error).message };
    }
  });

  // 認証セッション状態チェック
  ipcMain.handle('auth:check-session', (): boolean => {
    if (!secretModeSessionExpiry) return false;
    return Date.now() < secretModeSessionExpiry;
  });

  // 認証セッション開始
  ipcMain.handle('auth:start-session', (_, timeout: number): boolean => {
    secretModeSessionExpiry = Date.now() + timeout;
    return true;
  });

  // 認証セッション終了
  ipcMain.handle('auth:end-session', (): boolean => {
    secretModeSessionExpiry = null;
    return true;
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

  // URLをブラウザで開く（コピー元のブラウザで開く）
  const execAsync = promisify(exec);
  const browserApps = ['chrome', 'safari', 'firefox', 'edge', 'arc', 'brave', 'opera', 'vivaldi'];

  ipcMain.handle('clipboard:open-url', async (_, args: { url: string; copiedFromApp?: string }) => {
    const { url, copiedFromApp } = args;
    if (!url) return;

    hidePanel();
    unregisterPanelShortcuts();

    // コピー元がブラウザかどうか判定
    const lowerApp = copiedFromApp?.toLowerCase() || '';
    const isBrowser = browserApps.some(browser => lowerApp.includes(browser));

    if (isBrowser && copiedFromApp) {
      // コピー元のブラウザで開く
      try {
        await execAsync(`open -a "${copiedFromApp}" "${url}"`);
      } catch {
        // 失敗したらデフォルトブラウザで開く
        shell.openExternal(url);
      }
    } else {
      // デフォルトブラウザで開く
      shell.openExternal(url);
    }
  });

  // テーマ取得
  ipcMain.handle('app:get-theme', () => {
    return nativeTheme.shouldUseDarkColors ? 'dark' : 'light';
  });

  // 言語変更
  ipcMain.handle('settings:change-language', async (_, lang: 'system' | 'ja' | 'en') => {
    await changeLanguage(lang);
    // トレイメニューを再構築
    rebuildTrayMenu({
      onShowPanel: togglePanel,
      onShowSettings: showSettingsWindow,
    });
  });

  // アプリアイコン取得
  const appIconCache = new Map<string, string | null>();

  function findAppPath(appName: string): string | null {
    // 検索するディレクトリ
    const searchDirs = [
      '/Applications',
      '/System/Applications',
      '/System/Library/CoreServices',  // Finder など
      `${process.env.HOME}/Applications`
    ];

    // まず完全一致を試す（fs.existsSyncはexecより軽い）
    for (const dir of searchDirs) {
      const exactPath = `${dir}/${appName}.app`;
      if (fs.existsSync(exactPath)) {
        return exactPath;
      }
    }

    // 部分一致で検索（readdirSyncを使用、execより軽い）
    const lowerAppName = appName.toLowerCase();
    for (const dir of searchDirs) {
      try {
        const entries = fs.readdirSync(dir);
        const match = entries.find(entry =>
          entry.toLowerCase().includes(lowerAppName) && entry.endsWith('.app')
        );
        if (match) {
          return `${dir}/${match}`;
        }
      } catch {
        // ディレクトリが存在しない場合など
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
      const appPath = findAppPath(appName);

      if (!appPath) {
        appIconCache.set(appName, null);
        return null;
      }

      // .icnsファイルからアイコンを取得
      const dataUrl = await getAppIconFromIcns(appPath, appName);

      if (dataUrl) {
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

  // i18n初期化
  await initMainI18n(settings.language);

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

  // 設定ウィンドウを初期化
  initSettingsWindow({
    preloadPath: path.join(__dirname, 'preload.mjs'),
    devServerUrl: VITE_DEV_SERVER_URL,
    rendererDist: RENDERER_DIST,
  });

  // トレイアイコンを作成
  console.log('[Main] Creating tray...');
  try {
    createTray({
      onShowPanel: togglePanel,
      onShowSettings: showSettingsWindow,
    });
    console.log('[Main] Tray created');
  } catch (error) {
    console.error('[Main] Failed to create tray:', error);
  }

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
    systemPreferences.isTrustedAccessibilityClient(false);
  }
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
  destroyTray();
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
    const pendingRequests = new Map<string, Promise<OgpData>>(); // 進行中のリクエストを追跡
    ipcMain.handle('ogp:get-data', async (_, args: { url: string }): Promise<OgpData> => {
      const { url } = args;
      const emptyResult: OgpData = { image: null, title: null };
      if (!url) return emptyResult;

      // キャッシュチェック
      if (ogpCache.has(url)) {
        return ogpCache.get(url) ?? emptyResult;
      }

      // 進行中のリクエストがあれば、それを待つ（重複リクエスト防止）
      if (pendingRequests.has(url)) {
        return pendingRequests.get(url) ?? emptyResult;
      }

      const fetchOgp = async (): Promise<OgpData> => {
        try {
          const controller = new AbortController();
          const timeoutId = setTimeout(() => controller.abort(), 2000); // 2秒タイムアウト（5秒は長すぎて重くなる）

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
      };

      // リクエストを開始して追跡
      const promise = fetchOgp();
      pendingRequests.set(url, promise);

      try {
        return await promise;
      } finally {
        pendingRequests.delete(url);
      }
    });

    // 画像ファイルをBase64で取得するIPC
    ipcMain.handle('image:get-base64', (_, args: { imagePath: string }): string | null => {
      const { imagePath } = args;
      if (!imagePath || !fs.existsSync(imagePath)) {
        return null;
      }
      try {
        const data = fs.readFileSync(imagePath);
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
        return `data:${mimeType};base64,${base64}`;
      } catch {
        return null;
      }
    });

    setupIpcHandlers();
    createMainWindow();
    await initialize();
  });
}
