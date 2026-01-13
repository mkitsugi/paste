import { globalShortcut, BrowserWindow } from 'electron';
import { togglePanel, isPanelVisible, getPanelWindow } from '../window/panel';

// 安全にwebContents.sendを呼ぶヘルパー
function safeSend(panel: BrowserWindow, channel: string, ...args: unknown[]): void {
  try {
    if (!panel.isDestroyed()) {
      panel.webContents.send(channel, ...args);
    }
  } catch {
    // ウィンドウが閉じられた場合は無視
  }
}

let currentShortcut: string | null = null;
let panelShortcutsRegistered = false;

// スロットル用
let lastNavigateTime = 0;
const NAVIGATE_THROTTLE = 100; // ms

// パネル表示中に使用するショートカット
const PANEL_SHORTCUTS = {
  numbers: ['1', '2', '3', '4', '5', '6', '7', '8', '9'],
  navigationHorizontal: ['Left', 'Right'],
  navigationVertical: ['Up', 'Down'],
  actions: ['Return', 'Escape'],
  search: 'CommandOrControl+F',
  closeOnOtherApp: [] as string[],
};

export function registerShortcut(shortcut: string = 'F1'): boolean {
  // 既存のショートカットを解除
  unregisterShortcuts();

  // 新しいショートカットを登録
  const success = globalShortcut.register(shortcut, () => {
    const wasVisible = isPanelVisible();
    togglePanel();

    // パネルの表示状態が変わったらショートカットを更新
    if (wasVisible) {
      // パネルが閉じた
      unregisterPanelShortcuts();
    } else {
      // パネルが開いた
      registerPanelShortcuts();
    }
  });

  if (success) {
    currentShortcut = shortcut;
    console.log(`Global shortcut registered: ${shortcut}`);
  } else {
    console.error(`Failed to register shortcut: ${shortcut}`);
  }

  return success;
}

// パネル表示中のショートカットを登録
function registerPanelShortcuts(): void {
  if (panelShortcutsRegistered) return;

  const panel = getPanelWindow();
  if (!panel || panel.isDestroyed()) return;

  // スロットル時間をリセット
  lastNavigateTime = 0;

  // 数字キー (1-9)
  PANEL_SHORTCUTS.numbers.forEach((num) => {
    globalShortcut.register(num, () => {
      safeSend(panel, 'shortcut:number', parseInt(num, 10));
      // 数字キーは即座にペーストするのでショートカットを解除
      unregisterPanelShortcuts();
    });
  });

  // ナビゲーション (←→) - スロットル付き
  globalShortcut.register('Left', () => {
    const now = Date.now();
    console.log('[SHORTCUT] Left pressed, time since last:', now - lastNavigateTime);
    if (now - lastNavigateTime >= NAVIGATE_THROTTLE) {
      lastNavigateTime = now;
      console.log('[SHORTCUT] Sending navigate left');
      safeSend(panel, 'shortcut:navigate', 'left');
    }
  });
  globalShortcut.register('Right', () => {
    const now = Date.now();
    console.log('[SHORTCUT] Right pressed, time since last:', now - lastNavigateTime);
    if (now - lastNavigateTime >= NAVIGATE_THROTTLE) {
      lastNavigateTime = now;
      console.log('[SHORTCUT] Sending navigate right');
      safeSend(panel, 'shortcut:navigate', 'right');
    }
  });

  // ナビゲーション (↑↓) - スロットル付き
  globalShortcut.register('Up', () => {
    const now = Date.now();
    console.log('[SHORTCUT] Up pressed, time since last:', now - lastNavigateTime);
    if (now - lastNavigateTime >= NAVIGATE_THROTTLE) {
      lastNavigateTime = now;
      console.log('[SHORTCUT] Sending navigate up');
      safeSend(panel, 'shortcut:navigate', 'up');
    }
  });
  globalShortcut.register('Down', () => {
    const now = Date.now();
    console.log('[SHORTCUT] Down pressed, time since last:', now - lastNavigateTime);
    if (now - lastNavigateTime >= NAVIGATE_THROTTLE) {
      lastNavigateTime = now;
      console.log('[SHORTCUT] Sending navigate down');
      safeSend(panel, 'shortcut:navigate', 'down');
    }
  });

  // Enter - 1回だけ実行してショートカットを解除
  globalShortcut.register('Return', () => {
    safeSend(panel, 'shortcut:enter');
    // 即座にショートカットを解除して連続発火を防ぐ
    unregisterPanelShortcuts();
  });

  // Escape - フロントエンドでフォーカス状態に応じて処理
  globalShortcut.register('Escape', () => {
    safeSend(panel, 'shortcut:escape');
  });

  // Cmd+F (検索フォーカス)
  // レンダラー側で panel:activate を呼んでアクティブ化するので、ここはIPCを送るだけ
  globalShortcut.register(PANEL_SHORTCUTS.search, () => {
    safeSend(panel, 'shortcut:search');
  });

  panelShortcutsRegistered = true;
  console.log('Panel shortcuts registered');
}

// パネル表示中のショートカットを解除
export function unregisterPanelShortcuts(): void {
  if (!panelShortcutsRegistered) return;

  PANEL_SHORTCUTS.numbers.forEach((num) => {
    globalShortcut.unregister(num);
  });
  PANEL_SHORTCUTS.navigationHorizontal.forEach((key) => {
    globalShortcut.unregister(key);
  });
  PANEL_SHORTCUTS.navigationVertical.forEach((key) => {
    globalShortcut.unregister(key);
  });
  PANEL_SHORTCUTS.actions.forEach((key) => {
    globalShortcut.unregister(key);
  });
  globalShortcut.unregister(PANEL_SHORTCUTS.search);
  PANEL_SHORTCUTS.closeOnOtherApp.forEach((shortcut) => {
    globalShortcut.unregister(shortcut);
  });

  panelShortcutsRegistered = false;
  console.log('Panel shortcuts unregistered');
}

export function unregisterShortcuts(): void {
  if (currentShortcut) {
    globalShortcut.unregister(currentShortcut);
    currentShortcut = null;
  }
  unregisterPanelShortcuts();
}

export function unregisterAllShortcuts(): void {
  globalShortcut.unregisterAll();
  currentShortcut = null;
  panelShortcutsRegistered = false;
}

export function getCurrentShortcut(): string | null {
  return currentShortcut;
}

export function updateShortcut(newShortcut: string): boolean {
  return registerShortcut(newShortcut);
}
