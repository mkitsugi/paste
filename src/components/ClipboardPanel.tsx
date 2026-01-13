import { useCallback, useRef, useEffect, useState } from 'react'
import { Loader2 } from 'lucide-react'
import { SearchBar, SearchBarRef } from './SearchBar'
import { AppFilter, AppFilterRef } from './AppFilter'
import { CardList } from './CardList'
import { useClipboard } from '@/hooks/useClipboard'
import { cn } from '@/lib/utils'

type FocusArea = 'cards' | 'search' | 'appFilter'

export function ClipboardPanel() {
  const searchBarRef = useRef<SearchBarRef>(null)
  const appFilterRef = useRef<AppFilterRef>(null)
  const [focusArea, setFocusArea] = useState<FocusArea>('cards')

  const {
    items,
    filteredItems,
    selectedIndex,
    searchQuery,
    selectedApp,
    isLoading,
    theme,
    setSelectedIndex,
    selectNext,
    selectPrevious,
    selectByNumber,
    setSearchQuery,
    setSelectedApp,
    paste,
    pasteSelected,
    togglePin,
    deleteItem,
    closePanel,
  } = useClipboard()

  // 数字キーでの選択とペースト
  const handleNumber = useCallback(
    (num: number) => {
      const index = num - 1
      if (index >= 0 && index < filteredItems.length) {
        selectByNumber(num)
        const item = filteredItems[index]
        if (item) {
          paste(item.id)
        }
      }
    },
    [filteredItems, selectByNumber, paste]
  )

  // 検索バーにフォーカス
  const handleSearch = useCallback(async () => {
    console.log('[RENDERER] handleSearch called, searchBarRef:', searchBarRef.current)
    // パネルをアクティブ化してからフォーカス
    await window.ipcRenderer.invoke('panel:activate')
    // 少し待ってからフォーカス（アクティブ化が完了するのを待つ）
    setTimeout(() => {
      searchBarRef.current?.focus()
      setFocusArea('search')
    }, 50)
  }, [])

  // カード一覧にフォーカス
  const focusCards = useCallback(() => {
    searchBarRef.current?.blur()
    setFocusArea('cards')
  }, [])

  // アプリフィルターにフォーカス
  const focusAppFilter = useCallback(() => {
    searchBarRef.current?.blur()
    appFilterRef.current?.focus()
    setFocusArea('appFilter')
  }, [])

  // フォーカスエリアを取得
  const getFocusArea = useCallback(() => focusArea, [focusArea])

  // アプリアイコンナビゲーション
  const nextAppIcon = useCallback(() => {
    return appFilterRef.current?.next() ?? false
  }, [])

  const prevAppIcon = useCallback(() => {
    return appFilterRef.current?.prev() ?? false
  }, [])

  // アプリフィルター解除
  const clearAppFilter = useCallback(() => {
    setSelectedApp(null)
  }, [setSelectedApp])

  // アプリフィルターがかかっているか
  const hasAppFilter = useCallback(() => selectedApp !== null, [selectedApp])

  // 関数の最新参照を保持するref
  const handlersRef = useRef({
    handleNumber,
    selectPrevious,
    selectNext,
    pasteSelected,
    handleSearch,
    focusSearch: handleSearch,
    focusCards,
    focusAppFilter,
    getFocusArea,
    nextAppIcon,
    prevAppIcon,
    closePanel,
    clearAppFilter,
    hasAppFilter,
  })

  // 最新の関数参照を更新
  useEffect(() => {
    handlersRef.current = {
      handleNumber,
      selectPrevious,
      selectNext,
      pasteSelected,
      handleSearch,
      focusSearch: handleSearch,
      focusCards,
      focusAppFilter,
      getFocusArea,
      nextAppIcon,
      prevAppIcon,
      closePanel,
      clearAppFilter,
      hasAppFilter,
    }
  })

  // グローバルショートカットからのIPCイベントをリッスン（一度だけ登録）
  const listenersRegistered = useRef(false)

  useEffect(() => {
    // 既に登録済みならスキップ
    if (listenersRegistered.current) {
      console.log('[RENDERER] Listeners already registered, skipping')
      return
    }

    console.log('[RENDERER] Registering IPC listeners')
    listenersRegistered.current = true

    const handleShortcutNumber = (_event: any, num: number) => {
      handlersRef.current.handleNumber(num)
    }

    const handleShortcutNavigate = (
      _event: any,
      direction: 'left' | 'right' | 'up' | 'down'
    ) => {
      console.log('[RENDERER] Navigate received:', direction)
      const currentFocusArea = handlersRef.current.getFocusArea()

      switch (direction) {
        case 'left':
          if (currentFocusArea === 'appFilter') {
            // アプリフィルターで左 -> 前のアプリ or 検索欄（フィルタ解除）
            const hasPrevApp = handlersRef.current.prevAppIcon()
            if (!hasPrevApp) {
              handlersRef.current.clearAppFilter()
              handlersRef.current.focusSearch()
            }
          } else if (currentFocusArea === 'cards') {
            handlersRef.current.selectPrevious()
          }
          break
        case 'right':
          if (currentFocusArea === 'search') {
            // 検索欄で右 -> アプリフィルター
            handlersRef.current.focusAppFilter()
          } else if (currentFocusArea === 'appFilter') {
            // アプリフィルターで右 -> 次のアプリ
            handlersRef.current.nextAppIcon()
          } else if (currentFocusArea === 'cards') {
            handlersRef.current.selectNext()
          }
          break
        case 'up':
          if (currentFocusArea === 'cards') {
            // カード一覧で上 -> アプリフィルタ中ならアプリフィルターへ、そうでなければ検索欄へ
            if (handlersRef.current.hasAppFilter()) {
              handlersRef.current.focusAppFilter()
            } else {
              handlersRef.current.focusSearch()
            }
          }
          break
        case 'down':
          if (currentFocusArea === 'search' || currentFocusArea === 'appFilter') {
            // 検索欄/アプリフィルターで下 -> カード一覧にフォーカス（フィルタは維持）
            handlersRef.current.focusCards()
          }
          break
      }
    }

    const handleShortcutEnter = () => {
      // 検索欄にフォーカスがある時は Enter でペーストしない
      const currentFocusArea = handlersRef.current.getFocusArea()
      if (currentFocusArea === 'search') {
        return
      }
      handlersRef.current.pasteSelected()
    }

    const handleShortcutSearch = () => {
      handlersRef.current.handleSearch()
    }

    const handleShortcutEscape = () => {
      const currentFocusArea = handlersRef.current.getFocusArea()
      if (currentFocusArea === 'cards') {
        // カードにフォーカスがある時はパネルを閉じる
        handlersRef.current.closePanel()
      } else if (currentFocusArea === 'appFilter') {
        // アプリフィルターにフォーカスがある時はフィルタ解除してカードに戻す
        handlersRef.current.clearAppFilter()
        handlersRef.current.focusCards()
      } else {
        // 検索欄にフォーカスがある時はカードに戻す
        handlersRef.current.focusCards()
      }
    }

    // パネル表示時にフォーカスをカードに初期化
    const handlePanelShown = () => {
      console.log('[RENDERER] Panel shown, resetting focus to cards')
      handlersRef.current.focusCards()
    }

    // ウィンドウ内でのCmd+F/Ctrl+Fをキャッチ
    const handleKeyDown = (e: KeyboardEvent) => {
      console.log('[RENDERER] KeyDown:', e.key, 'meta:', e.metaKey, 'ctrl:', e.ctrlKey)
      if ((e.metaKey || e.ctrlKey) && e.key === 'f') {
        e.preventDefault()
        console.log('[RENDERER] Cmd+F detected, calling handleSearch')
        handlersRef.current.handleSearch()
      }
    }

    window.addEventListener('keydown', handleKeyDown)
    window.ipcRenderer.on('panel:shown', handlePanelShown)
    window.ipcRenderer.on('shortcut:number', handleShortcutNumber)
    window.ipcRenderer.on('shortcut:navigate', handleShortcutNavigate)
    window.ipcRenderer.on('shortcut:enter', handleShortcutEnter)
    window.ipcRenderer.on('shortcut:search', handleShortcutSearch)
    window.ipcRenderer.on('shortcut:escape', handleShortcutEscape)

    return () => {
      console.log('[RENDERER] Unregistering IPC listeners')
      window.removeEventListener('keydown', handleKeyDown)
      window.ipcRenderer.off('panel:shown', handlePanelShown)
      window.ipcRenderer.off('shortcut:number', handleShortcutNumber)
      window.ipcRenderer.off('shortcut:navigate', handleShortcutNavigate)
      window.ipcRenderer.off('shortcut:enter', handleShortcutEnter)
      window.ipcRenderer.off('shortcut:search', handleShortcutSearch)
      window.ipcRenderer.off('shortcut:escape', handleShortcutEscape)
      listenersRegistered.current = false
    }
  }, []) // 空の依存配列で一度だけ実行

  return (
    <div
      className={cn(
        'h-full flex flex-col smooth-corners-system p-2',
        'bg-transparent', // Liquid Glass効果を見せるため透明に
        'rounded-xl',
        theme === 'dark' ? 'dark' : ''
      )}
    >
      {/* ヘッダー */}
      <div className="flex-shrink-0 p-1 flex items-center gap-2">
        <div className="flex-1">
          <SearchBar
            ref={searchBarRef}
            value={searchQuery}
            onChange={setSearchQuery}
            placeholder="Search clipboard history..."
          />
        </div>
        <AppFilter
          ref={appFilterRef}
          items={items}
          selectedApp={selectedApp}
          onSelectApp={setSelectedApp}
          hasFocus={focusArea === 'appFilter'}
        />
      </div>

      {/* コンテンツ */}
      <div className="flex-1 min-h-0">
        {isLoading ? (
          <div className="flex items-center justify-center h-full">
            <Loader2 className="w-6 h-6 animate-spin text-muted-foreground" />
          </div>
        ) : (
          <CardList
            items={filteredItems}
            selectedIndex={selectedIndex}
            onSelect={setSelectedIndex}
            onPaste={paste}
            onTogglePin={togglePin}
            onDelete={deleteItem}
            hasFocus={focusArea === 'cards'}
          />
        )}
      </div>

      {/* フッター（ヒント） */}
      {/*<div className="flex-shrink-0 px-3 py-2 border-t border-border/30">
        <div className="flex items-center justify-between text-xs text-muted-foreground">
          <div className="flex items-center gap-4">
            <span>
              <kbd className="px-1 py-0.5 bg-muted rounded text-[10px]">←</kbd>
              <kbd className="px-1 py-0.5 bg-muted rounded text-[10px] ml-0.5">
                →
              </kbd>{' '}
              Navigate
            </span>
            <span>
              <kbd className="px-1 py-0.5 bg-muted rounded text-[10px]">
                1-9
              </kbd>{' '}
              Quick select
            </span>
            <span>
              <kbd className="px-1 py-0.5 bg-muted rounded text-[10px]">⌘F</kbd>{' '}
              Search
            </span>
            <span>
              <kbd className="px-1 py-0.5 bg-muted rounded text-[10px]">
                Enter
              </kbd>{' '}
              Paste
            </span>
            <span>
              <kbd className="px-1 py-0.5 bg-muted rounded text-[10px]">
                Esc
              </kbd>{' '}
              Close
            </span>
          </div>
          <span>{filteredItems.length} items</span>
        </div>
      </div>*/}
    </div>
  )
}
