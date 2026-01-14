import { useEffect, useCallback } from 'react';
import { useClipboardStore } from '../stores/clipboardStore';
import type { ClipboardItem, Settings } from '../types/clipboard';
import { isUrl } from './useOgpImage';

// IPC呼び出し用のヘルパー
const ipc = {
  getHistory: (args?: { limit?: number; offset?: number }) =>
    window.ipcRenderer.invoke('clipboard:get-history', args),
  getSecretHistory: (args?: { limit?: number; offset?: number }) =>
    window.ipcRenderer.invoke('clipboard:get-secret-history', args),
  search: (query: string) =>
    window.ipcRenderer.invoke('clipboard:search', { query }),
  searchSecret: (query: string) =>
    window.ipcRenderer.invoke('clipboard:search-secret', { query }),
  paste: (id: string) =>
    window.ipcRenderer.invoke('clipboard:paste', { id }),
  copy: (id: string) =>
    window.ipcRenderer.invoke('clipboard:copy', { id }),
  delete: (id: string) =>
    window.ipcRenderer.invoke('clipboard:delete', { id }),
  togglePin: (id: string) =>
    window.ipcRenderer.invoke('clipboard:toggle-pin', { id }),
  toggleSecret: (id: string) =>
    window.ipcRenderer.invoke('clipboard:toggle-secret', { id }),
  clearHistory: (includeSecret?: boolean) =>
    window.ipcRenderer.invoke('clipboard:clear-history', { includeSecret }),
  getSettings: () =>
    window.ipcRenderer.invoke('settings:get'),
  updateSettings: (updates: Partial<Settings>) =>
    window.ipcRenderer.invoke('settings:update', updates),
  closePanel: () =>
    window.ipcRenderer.invoke('panel:close'),
  getTheme: () =>
    window.ipcRenderer.invoke('app:get-theme'),
  openUrl: (url: string, copiedFromApp?: string) =>
    window.ipcRenderer.invoke('clipboard:open-url', { url, copiedFromApp }),
  // 認証関連
  promptTouchID: () =>
    window.ipcRenderer.invoke('auth:prompt-touchid') as Promise<{ success: boolean; error?: string }>,
  checkAuthSession: () =>
    window.ipcRenderer.invoke('auth:check-session') as Promise<boolean>,
  startAuthSession: (timeout: number) =>
    window.ipcRenderer.invoke('auth:start-session', timeout),
  endAuthSession: () =>
    window.ipcRenderer.invoke('auth:end-session'),
};

export function useClipboard() {
  const {
    items,
    filteredItems,
    selectedIndex,
    searchQuery,
    selectedApp,
    showPinnedOnly,
    settings,
    isLoading,
    theme,
    isSecretMode,
    secretItems,
    filteredSecretItems,
    setItems,
    addItem,
    removeItem,
    updateItem,
    setSearchQuery,
    setSelectedApp,
    setSelectedIndex,
    selectNext,
    selectPrevious,
    selectByNumber,
    togglePin: togglePinState,
    toggleShowPinnedOnly,
    setSettings,
    setTheme,
    setLoading,
    setSecretMode,
    setSecretItems,
    toggleItemSecret,
  } = useClipboardStore();

  // 初期データの読み込み
  useEffect(() => {
    const init = async () => {
      setLoading(true);
      try {
        const [history, settingsData, themeData] = await Promise.all([
          ipc.getHistory(),
          ipc.getSettings(),
          ipc.getTheme(),
        ]);
        setItems(history);
        setSettings(settingsData);
        setTheme(themeData);
      } catch (error) {
        console.error('Failed to initialize:', error);
      } finally {
        setLoading(false);
      }
    };

    init();
  }, []);

  // IPCイベントのリスナー
  useEffect(() => {
    const handleNewItem = (_event: any, item: ClipboardItem) => {
      addItem(item);
    };

    const handleThemeChange = (_event: any, newTheme: 'light' | 'dark') => {
      if (settings?.theme === 'system') {
        setTheme(newTheme);
      }
    };

    const handlePanelShown = () => {
      // パネル表示時に選択をリセット
      setSelectedIndex(0);
      setSearchQuery('');
      setSelectedApp(null);
    };

    window.ipcRenderer.on('clipboard:new-item', handleNewItem);
    window.ipcRenderer.on('theme:changed', handleThemeChange);
    window.ipcRenderer.on('panel:shown', handlePanelShown);

    return () => {
      window.ipcRenderer.off('clipboard:new-item', handleNewItem);
      window.ipcRenderer.off('theme:changed', handleThemeChange);
      window.ipcRenderer.off('panel:shown', handlePanelShown);
    };
  }, [settings?.theme]);

  // ペースト
  const paste = useCallback(async (id: string) => {
    try {
      await ipc.paste(id);
    } catch (error) {
      console.error('Failed to paste:', error);
    }
  }, []);

  // 選択中のアイテムをペースト
  const pasteSelected = useCallback(async () => {
    const currentItems = isSecretMode ? filteredSecretItems : filteredItems;
    const item = currentItems[selectedIndex];
    if (item) {
      await paste(item.id);
    }
  }, [filteredItems, filteredSecretItems, selectedIndex, paste, isSecretMode]);

  // 選択中のアイテムをコピー（パネルを閉じずにクリップボードにコピー）
  const copySelected = useCallback(async (): Promise<string | null> => {
    const currentItems = isSecretMode ? filteredSecretItems : filteredItems;
    const item = currentItems[selectedIndex];
    if (item) {
      const success = await ipc.copy(item.id);
      return success ? item.id : null;
    }
    return null;
  }, [filteredItems, filteredSecretItems, selectedIndex, isSecretMode]);

  // 削除
  const deleteItem = useCallback(async (id: string) => {
    try {
      await ipc.delete(id);
      removeItem(id);
    } catch (error) {
      console.error('Failed to delete:', error);
    }
  }, [removeItem]);

  // ピントグル
  const togglePin = useCallback(async (id: string) => {
    try {
      const updated = await ipc.togglePin(id);
      if (updated) {
        updateItem(updated);
        togglePinState(id);
      }
    } catch (error) {
      console.error('Failed to toggle pin:', error);
    }
  }, [updateItem, togglePinState]);

  // 履歴クリア
  const clearHistory = useCallback(async () => {
    try {
      await ipc.clearHistory();
      setItems(items.filter((item) => item.isPinned));
    } catch (error) {
      console.error('Failed to clear history:', error);
    }
  }, [items, setItems]);

  // パネルを閉じる
  const closePanel = useCallback(async () => {
    await ipc.closePanel();
  }, []);

  // URLをブラウザで開く
  const openUrlSelected = useCallback(async () => {
    const currentItems = isSecretMode ? filteredSecretItems : filteredItems;
    const item = currentItems[selectedIndex];
    if (item && item.contentType === 'text' && item.textContent && isUrl(item.textContent)) {
      await ipc.openUrl(item.textContent, item.copiedFromApp);
    }
  }, [filteredItems, filteredSecretItems, selectedIndex, isSecretMode]);

  // シークレットモード認証
  const authenticateSecretMode = useCallback(async (): Promise<boolean> => {
    try {
      // セッションチェック
      const isAuthenticated = await ipc.checkAuthSession();
      if (isAuthenticated) return true;

      // Touch ID認証
      const result = await ipc.promptTouchID();
      if (result.success) {
        // セッション開始
        const sessionTimeout = settings?.secretModeSessionTimeout || 300000;
        await ipc.startAuthSession(sessionTimeout);
        return true;
      }
      return false;
    } catch (error) {
      console.error('Authentication failed:', error);
      return false;
    }
  }, [settings]);

  // シークレットモードに入る
  const enterSecretMode = useCallback(async (): Promise<boolean> => {
    const authenticated = await authenticateSecretMode();
    if (!authenticated) return false;

    try {
      const secretHistory = await ipc.getSecretHistory();
      setSecretItems(secretHistory);
      setSecretMode(true);
      return true;
    } catch (error) {
      console.error('Failed to enter secret mode:', error);
      return false;
    }
  }, [authenticateSecretMode, setSecretItems, setSecretMode]);

  // シークレットモードから出る
  const exitSecretMode = useCallback(() => {
    setSecretMode(false);
  }, [setSecretMode]);

  // シークレットフラグトグル
  const toggleSecret = useCallback(async (id: string) => {
    try {
      const updated = await ipc.toggleSecret(id);
      if (updated) {
        toggleItemSecret(id);
      }
    } catch (error) {
      console.error('Failed to toggle secret:', error);
    }
  }, [toggleItemSecret]);

  // 選択中アイテムのシークレットトグル
  const toggleSecretSelected = useCallback(async () => {
    const currentItems = isSecretMode ? filteredSecretItems : filteredItems;
    const item = currentItems[selectedIndex];
    if (item) {
      await toggleSecret(item.id);
    }
  }, [filteredItems, filteredSecretItems, selectedIndex, isSecretMode, toggleSecret]);

  // 設定更新
  const updateSettings = useCallback(async (updates: Partial<Settings>) => {
    try {
      const newSettings = await ipc.updateSettings(updates);
      setSettings(newSettings);

      // テーマ変更時
      if (updates.theme) {
        if (updates.theme === 'system') {
          const systemTheme = await ipc.getTheme();
          setTheme(systemTheme);
        } else {
          setTheme(updates.theme);
        }
      }
    } catch (error) {
      console.error('Failed to update settings:', error);
    }
  }, [setSettings, setTheme]);

  return {
    // 状態
    items,
    filteredItems,
    selectedIndex,
    searchQuery,
    selectedApp,
    showPinnedOnly,
    settings,
    isLoading,
    theme,

    // シークレットモード状態
    isSecretMode,
    secretItems,
    filteredSecretItems,

    // 選択関連
    setSelectedIndex,
    selectNext,
    selectPrevious,
    selectByNumber,

    // 検索・フィルター
    setSearchQuery,
    setSelectedApp,
    toggleShowPinnedOnly,

    // アクション
    paste,
    pasteSelected,
    copySelected,
    deleteItem,
    togglePin,
    clearHistory,
    closePanel,
    updateSettings,
    openUrlSelected,

    // シークレットモードアクション
    enterSecretMode,
    exitSecretMode,
    toggleSecret,
    toggleSecretSelected,
  };
}
