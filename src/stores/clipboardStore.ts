import { create } from 'zustand';
import type { ClipboardItem, Tag, Settings } from '../types/clipboard';

interface ClipboardState {
  // 状態
  items: ClipboardItem[];
  filteredItems: ClipboardItem[];
  selectedIndex: number;
  searchQuery: string;
  selectedApp: string | null;
  showPinnedOnly: boolean;
  tags: Tag[];
  settings: Settings | null;
  isLoading: boolean;
  theme: 'light' | 'dark';

  // シークレットモード状態
  isSecretMode: boolean;
  secretItems: ClipboardItem[];
  filteredSecretItems: ClipboardItem[];

  // アクション
  setItems: (items: ClipboardItem[]) => void;
  addItem: (item: ClipboardItem) => void;
  removeItem: (id: string) => void;
  updateItem: (item: ClipboardItem) => void;
  setSearchQuery: (query: string) => void;
  setSelectedApp: (app: string | null) => void;
  setSelectedIndex: (index: number) => void;
  selectNext: () => void;
  selectPrevious: () => void;
  selectByNumber: (num: number) => void;
  togglePin: (id: string) => void;
  toggleShowPinnedOnly: () => void;
  setTags: (tags: Tag[]) => void;
  setSettings: (settings: Settings) => void;
  setTheme: (theme: 'light' | 'dark') => void;
  setLoading: (loading: boolean) => void;
  reset: () => void;

  // シークレットモードアクション
  setSecretMode: (enabled: boolean) => void;
  setSecretItems: (items: ClipboardItem[]) => void;
  toggleItemSecret: (id: string) => void;
}

const initialState = {
  items: [],
  filteredItems: [],
  selectedIndex: 0,
  searchQuery: '',
  selectedApp: null as string | null,
  showPinnedOnly: false,
  tags: [],
  settings: null,
  isLoading: true,
  theme: 'dark' as const,

  // シークレットモード
  isSecretMode: false,
  secretItems: [] as ClipboardItem[],
  filteredSecretItems: [] as ClipboardItem[],
};

export const useClipboardStore = create<ClipboardState>((set, get) => ({
  ...initialState,

  setItems: (items) => {
    const { searchQuery, selectedApp, showPinnedOnly } = get();
    set({
      items,
      filteredItems: filterItems(items, searchQuery, selectedApp, showPinnedOnly),
      isLoading: false,
    });
  },

  addItem: (item) => {
    const { items, secretItems, searchQuery, selectedApp, showPinnedOnly, settings } = get();
    const maxItems = settings?.maxHistoryItems || 200;

    // シークレットアイテムはsecretItemsに追加
    if (item.isSecret) {
      const newSecretItems = [item, ...secretItems].slice(0, maxItems);
      set({
        secretItems: newSecretItems,
        filteredSecretItems: filterItems(newSecretItems, searchQuery, selectedApp, showPinnedOnly),
      });
    } else {
      // 通常アイテムはitemsに追加
      const newItems = [item, ...items].slice(0, maxItems);
      set({
        items: newItems,
        filteredItems: filterItems(newItems, searchQuery, selectedApp, showPinnedOnly),
      });
    }
  },

  removeItem: (id) => {
    const { items, secretItems, searchQuery, selectedApp, showPinnedOnly, isSecretMode } = get();

    if (isSecretMode) {
      // シークレットモードではシークレットアイテムから削除
      const newSecretItems = secretItems.filter((item) => item.id !== id);
      set({
        secretItems: newSecretItems,
        filteredSecretItems: filterItems(newSecretItems, searchQuery, selectedApp, showPinnedOnly),
      });
    } else {
      // 通常モードでは通常アイテムから削除
      const newItems = items.filter((item) => item.id !== id);
      set({
        items: newItems,
        filteredItems: filterItems(newItems, searchQuery, selectedApp, showPinnedOnly),
      });
    }
  },

  updateItem: (updatedItem) => {
    const { items, searchQuery, selectedApp, showPinnedOnly } = get();
    const newItems = items.map((item) =>
      item.id === updatedItem.id ? updatedItem : item
    );

    set({
      items: newItems,
      filteredItems: filterItems(newItems, searchQuery, selectedApp, showPinnedOnly),
    });
  },

  setSearchQuery: (query) => {
    const { items, secretItems, selectedApp, showPinnedOnly } = get();
    set({
      searchQuery: query,
      filteredItems: filterItems(items, query, selectedApp, showPinnedOnly),
      filteredSecretItems: filterItems(secretItems, query, selectedApp, showPinnedOnly),
      selectedIndex: 0,
    });
  },

  setSelectedApp: (app) => {
    const { items, secretItems, searchQuery, showPinnedOnly } = get();
    set({
      selectedApp: app,
      filteredItems: filterItems(items, searchQuery, app, showPinnedOnly),
      filteredSecretItems: filterItems(secretItems, searchQuery, app, showPinnedOnly),
      selectedIndex: 0,
    });
  },

  setSelectedIndex: (index) => {
    const { filteredItems } = get();
    const maxIndex = Math.max(0, filteredItems.length - 1);
    set({ selectedIndex: Math.max(0, Math.min(index, maxIndex)) });
  },

  selectNext: () => {
    const { selectedIndex, filteredItems } = get();
    const maxIndex = Math.max(0, filteredItems.length - 1);
    const newIndex = Math.min(selectedIndex + 1, maxIndex);
    set({ selectedIndex: newIndex });
  },

  selectPrevious: () => {
    const { selectedIndex } = get();
    const newIndex = Math.max(selectedIndex - 1, 0);
    set({ selectedIndex: newIndex });
  },

  selectByNumber: (num) => {
    const { filteredItems } = get();
    const index = num - 1;
    if (index >= 0 && index < filteredItems.length) {
      set({ selectedIndex: index });
    }
  },

  togglePin: (id) => {
    const { items, searchQuery, selectedApp, showPinnedOnly } = get();
    const newItems = items.map((item) =>
      item.id === id ? { ...item, isPinned: !item.isPinned } : item
    );

    // ピンされたアイテムを先頭に
    newItems.sort((a, b) => {
      if (a.isPinned && !b.isPinned) return -1;
      if (!a.isPinned && b.isPinned) return 1;
      return new Date(b.lastUsedAt).getTime() - new Date(a.lastUsedAt).getTime();
    });

    set({
      items: newItems,
      filteredItems: filterItems(newItems, searchQuery, selectedApp, showPinnedOnly),
    });
  },

  toggleShowPinnedOnly: () => {
    const { items, secretItems, searchQuery, selectedApp, showPinnedOnly } = get();
    const newShowPinnedOnly = !showPinnedOnly;
    set({
      showPinnedOnly: newShowPinnedOnly,
      filteredItems: filterItems(items, searchQuery, selectedApp, newShowPinnedOnly),
      filteredSecretItems: filterItems(secretItems, searchQuery, selectedApp, newShowPinnedOnly),
      selectedIndex: 0,
    });
  },

  setTags: (tags) => set({ tags }),

  setSettings: (settings) => set({ settings }),

  setTheme: (theme) => set({ theme }),

  setLoading: (isLoading) => set({ isLoading }),

  reset: () => set({ ...initialState, isLoading: false }),

  // シークレットモードアクション
  setSecretMode: (enabled) => {
    set({
      isSecretMode: enabled,
      selectedIndex: 0,
    });
  },

  setSecretItems: (items) => {
    const { searchQuery, selectedApp, showPinnedOnly } = get();
    set({
      secretItems: items,
      filteredSecretItems: filterItems(items, searchQuery, selectedApp, showPinnedOnly),
    });
  },

  toggleItemSecret: (id) => {
    const { items, secretItems, searchQuery, selectedApp, showPinnedOnly, isSecretMode } = get();

    if (isSecretMode) {
      // シークレットモード: アイテムを通常リストに移動
      const item = secretItems.find(i => i.id === id);
      if (item) {
        const newSecretItems = secretItems.filter(i => i.id !== id);
        const movedItem = { ...item, isSecret: false };
        const newItems = [movedItem, ...items];
        newItems.sort((a, b) => {
          if (a.isPinned && !b.isPinned) return -1;
          if (!a.isPinned && b.isPinned) return 1;
          return new Date(b.lastUsedAt).getTime() - new Date(a.lastUsedAt).getTime();
        });
        set({
          secretItems: newSecretItems,
          filteredSecretItems: filterItems(newSecretItems, searchQuery, selectedApp, showPinnedOnly),
          items: newItems,
          filteredItems: filterItems(newItems, searchQuery, selectedApp, showPinnedOnly),
        });
      }
    } else {
      // 通常モード: アイテムをシークレットリストに移動
      const item = items.find(i => i.id === id);
      if (item) {
        const newItems = items.filter(i => i.id !== id);
        const movedItem = { ...item, isSecret: true };
        const newSecretItems = [movedItem, ...secretItems];
        newSecretItems.sort((a, b) => {
          if (a.isPinned && !b.isPinned) return -1;
          if (!a.isPinned && b.isPinned) return 1;
          return new Date(b.lastUsedAt).getTime() - new Date(a.lastUsedAt).getTime();
        });
        set({
          items: newItems,
          filteredItems: filterItems(newItems, searchQuery, selectedApp, showPinnedOnly),
          secretItems: newSecretItems,
          filteredSecretItems: filterItems(newSecretItems, searchQuery, selectedApp, showPinnedOnly),
        });
      }
    }
  },
}));

// ヘルパー関数
function filterItems(
  items: ClipboardItem[],
  query: string,
  selectedApp: string | null,
  showPinnedOnly: boolean
): ClipboardItem[] {
  let result = items;

  // ピン留めフィルター
  if (showPinnedOnly) {
    result = result.filter((item) => item.isPinned);
  }

  // アプリでフィルタリング
  if (selectedApp) {
    result = result.filter((item) => item.copiedFromApp === selectedApp);
  }

  // テキストでフィルタリング
  if (query.trim()) {
    const lowerQuery = query.toLowerCase();
    result = result.filter((item) =>
      item.previewText.toLowerCase().includes(lowerQuery)
    );
  }

  return result;
}
