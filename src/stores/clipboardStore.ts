import { create } from 'zustand';
import type { ClipboardItem, Tag, Settings } from '../types/clipboard';

interface ClipboardState {
  // 状態
  items: ClipboardItem[];
  filteredItems: ClipboardItem[];
  selectedIndex: number;
  searchQuery: string;
  selectedApp: string | null;
  tags: Tag[];
  settings: Settings | null;
  isLoading: boolean;
  theme: 'light' | 'dark';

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
  setTags: (tags: Tag[]) => void;
  setSettings: (settings: Settings) => void;
  setTheme: (theme: 'light' | 'dark') => void;
  setLoading: (loading: boolean) => void;
  reset: () => void;
}

const initialState = {
  items: [],
  filteredItems: [],
  selectedIndex: 0,
  searchQuery: '',
  selectedApp: null as string | null,
  tags: [],
  settings: null,
  isLoading: true,
  theme: 'dark' as const,
};

export const useClipboardStore = create<ClipboardState>((set, get) => ({
  ...initialState,

  setItems: (items) => {
    const { searchQuery, selectedApp } = get();
    set({
      items,
      filteredItems: filterItems(items, searchQuery, selectedApp),
      isLoading: false,
    });
  },

  addItem: (item) => {
    const { items, searchQuery, selectedApp, settings } = get();
    const maxItems = settings?.maxHistoryItems || 200;

    // 新しいアイテムを先頭に追加
    const newItems = [item, ...items].slice(0, maxItems);

    set({
      items: newItems,
      filteredItems: filterItems(newItems, searchQuery, selectedApp),
    });
  },

  removeItem: (id) => {
    const { items, searchQuery, selectedApp } = get();
    const newItems = items.filter((item) => item.id !== id);

    set({
      items: newItems,
      filteredItems: filterItems(newItems, searchQuery, selectedApp),
    });
  },

  updateItem: (updatedItem) => {
    const { items, searchQuery, selectedApp } = get();
    const newItems = items.map((item) =>
      item.id === updatedItem.id ? updatedItem : item
    );

    set({
      items: newItems,
      filteredItems: filterItems(newItems, searchQuery, selectedApp),
    });
  },

  setSearchQuery: (query) => {
    const { items, selectedApp } = get();
    set({
      searchQuery: query,
      filteredItems: filterItems(items, query, selectedApp),
      selectedIndex: 0,
    });
  },

  setSelectedApp: (app) => {
    const { items, searchQuery } = get();
    set({
      selectedApp: app,
      filteredItems: filterItems(items, searchQuery, app),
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
    console.log('[STORE] selectNext:', selectedIndex, '->', newIndex);
    set({ selectedIndex: newIndex });
  },

  selectPrevious: () => {
    const { selectedIndex } = get();
    const newIndex = Math.max(selectedIndex - 1, 0);
    console.log('[STORE] selectPrevious:', selectedIndex, '->', newIndex);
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
    const { items, searchQuery, selectedApp } = get();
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
      filteredItems: filterItems(newItems, searchQuery, selectedApp),
    });
  },

  setTags: (tags) => set({ tags }),

  setSettings: (settings) => set({ settings }),

  setTheme: (theme) => set({ theme }),

  setLoading: (isLoading) => set({ isLoading }),

  reset: () => set({ ...initialState, isLoading: false }),
}));

// ヘルパー関数
function filterItems(items: ClipboardItem[], query: string, selectedApp: string | null): ClipboardItem[] {
  let result = items;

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
