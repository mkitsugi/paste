import { BrowserWindow, nativeTheme } from 'electron';
import path from 'node:path';

let settingsWindow: BrowserWindow | null = null;

interface SettingsWindowOptions {
  preloadPath: string;
  devServerUrl?: string;
  rendererDist: string;
}

let windowOptions: SettingsWindowOptions | null = null;

export function initSettingsWindow(options: SettingsWindowOptions): void {
  windowOptions = options;
}

export function createSettingsWindow(): BrowserWindow {
  if (!windowOptions) {
    throw new Error('Settings window not initialized. Call initSettingsWindow first.');
  }

  // 既存のウィンドウがあればフォーカス
  if (settingsWindow && !settingsWindow.isDestroyed()) {
    settingsWindow.focus();
    return settingsWindow;
  }

  const { preloadPath, devServerUrl, rendererDist } = windowOptions;

  settingsWindow = new BrowserWindow({
    width: 680,
    height: 520,
    minWidth: 500,
    minHeight: 400,
    title: 'Pastit Settings',
    titleBarStyle: 'hiddenInset', // macOSスタイル
    trafficLightPosition: { x: 16, y: 16 },
    vibrancy: 'window', // macOSのブラー効果
    visualEffectState: 'active',
    backgroundColor: nativeTheme.shouldUseDarkColors ? '#1e1e1e' : '#f5f5f5',
    show: false,
    webPreferences: {
      preload: preloadPath,
      nodeIntegration: false,
      contextIsolation: true,
    },
  });

  // ウィンドウの準備ができたら表示
  settingsWindow.once('ready-to-show', () => {
    settingsWindow?.show();
  });

  // 設定ページをロード
  if (devServerUrl) {
    settingsWindow.loadURL(`${devServerUrl}#/settings`);
  } else {
    settingsWindow.loadFile(path.join(rendererDist, 'index.html'), {
      hash: '/settings',
    });
  }

  // ウィンドウが閉じられたら参照をクリア
  settingsWindow.on('closed', () => {
    settingsWindow = null;
  });

  return settingsWindow;
}

export function showSettingsWindow(): void {
  if (settingsWindow && !settingsWindow.isDestroyed()) {
    settingsWindow.focus();
  } else {
    createSettingsWindow();
  }
}

export function getSettingsWindow(): BrowserWindow | null {
  return settingsWindow;
}

export function closeSettingsWindow(): void {
  if (settingsWindow && !settingsWindow.isDestroyed()) {
    settingsWindow.close();
  }
}
