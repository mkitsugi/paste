import { useEffect, useCallback } from 'react';
import { useClipboardStore } from '../stores/clipboardStore';
import type { ClipboardItem, Settings } from '../types/clipboard';

// IPC呼び出し用のヘルパー
const ipc = {
  getHistory: (args?: { limit?: number; offset?: number }) =>
    window.ipcRenderer.invoke('clipboard:get-history', args),
  search: (query: string) =>
    window.ipcRenderer.invoke('clipboard:search', { query }),
  paste: (id: string) =>
    window.ipcRenderer.invoke('clipboard:paste', { id }),
  delete: (id: string) =>
    window.ipcRenderer.invoke('clipboard:delete', { id }),
  togglePin: (id: string) =>
    window.ipcRenderer.invoke('clipboard:toggle-pin', { id }),
  clearHistory: () =>
    window.ipcRenderer.invoke('clipboard:clear-history'),
  getSettings: () =>
    window.ipcRenderer.invoke('settings:get'),
  updateSettings: (updates: Partial<Settings>) =>
    window.ipcRenderer.invoke('settings:update', updates),
  closePanel: () =>
    window.ipcRenderer.invoke('panel:close'),
  getTheme: () =>
    window.ipcRenderer.invoke('app:get-theme'),
};

export function useClipboard() {
  const {
    items,
    filteredItems,
    selectedIndex,
    searchQuery,
    selectedApp,
    settings,
    isLoading,
    theme,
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
    setSettings,
    setTheme,
    setLoading,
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
    const item = filteredItems[selectedIndex];
    if (item) {
      await paste(item.id);
    }
  }, [filteredItems, selectedIndex, paste]);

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
    settings,
    isLoading,
    theme,

    // 選択関連
    setSelectedIndex,
    selectNext,
    selectPrevious,
    selectByNumber,

    // 検索・フィルター
    setSearchQuery,
    setSelectedApp,

    // アクション
    paste,
    pasteSelected,
    deleteItem,
    togglePin,
    clearHistory,
    closePanel,
    updateSettings,
  };
}
