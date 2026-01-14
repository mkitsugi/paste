import { useCallback, useRef, useEffect, useState } from 'react'
import { Loader2, Lock } from 'lucide-react'
import { SearchBar, SearchBarRef } from './SearchBar'
import { AppFilter, AppFilterRef } from './AppFilter'
import { CardList } from './CardList'
import { useClipboard } from '@/hooks/useClipboard'
import { cn } from '@/lib/utils'

type FocusArea = 'cards' | 'search' | 'pinFilter' | 'appFilter' | 'secretMode'

export function ClipboardPanel() {
  const searchBarRef = useRef<SearchBarRef>(null)
  const appFilterRef = useRef<AppFilterRef>(null)
  const [focusArea, setFocusArea] = useState<FocusArea>('cards')
  const [isCmdPressed, setIsCmdPressed] = useState(false)
  const [copiedItemId, setCopiedItemId] = useState<string | null>(null)

  const {
    items,
    filteredItems,
    selectedIndex,
    searchQuery,
    selectedApp,
    showPinnedOnly,
    isLoading,
    theme,
    isSecretMode,
    filteredSecretItems,
    setSelectedIndex,
    selectNext,
    selectPrevious,
    selectByNumber,
    setSearchQuery,
    setSelectedApp,
    toggleShowPinnedOnly,
    paste,
    pasteSelected,
    copySelected,
    togglePin,
    deleteItem,
    closePanel,
    openUrlSelected,
    enterSecretMode,
    exitSecretMode,
    toggleSecret,
    toggleSecretSelected,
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

  // ピンフィルターにフォーカス（フォーカス時に自動でフィルター適用）
  const focusPinFilter = useCallback(() => {
    searchBarRef.current?.blur()
    if (!showPinnedOnly) {
      toggleShowPinnedOnly()
    }
    setFocusArea('pinFilter')
  }, [showPinnedOnly, toggleShowPinnedOnly])

  // アプリフィルターにフォーカス
  const focusAppFilter = useCallback(() => {
    searchBarRef.current?.blur()
    appFilterRef.current?.focus()
    setFocusArea('appFilter')
  }, [])

  // シークレットモードカードにフォーカス
  const focusSecretMode = useCallback(() => {
    searchBarRef.current?.blur()
    setFocusArea('secretMode')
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

  // ピンフィルターがかかっているか
  const hasPinFilter = useCallback(() => showPinnedOnly, [showPinnedOnly])

  // 選択中のアイテムをピン留め
  const togglePinSelected = useCallback(() => {
    const item = filteredItems[selectedIndex]
    if (item) {
      togglePin(item.id)
    }
  }, [filteredItems, selectedIndex, togglePin])

  // シークレットモードに入る
  const handleEnterSecretMode = useCallback(async () => {
    const success = await enterSecretMode()
    if (success) {
      setFocusArea('secretMode')
    }
  }, [enterSecretMode])

  // シークレットモードから出る
  const handleExitSecretMode = useCallback(() => {
    exitSecretMode()
    setFocusArea('cards')
  }, [exitSecretMode])

  // コピー処理（オーバーレイ表示付き）
  const handleCopySelected = useCallback(async () => {
    const copiedId = await copySelected()
    if (copiedId) {
      setCopiedItemId(copiedId)
      // 1.5秒後にオーバーレイを非表示
      setTimeout(() => setCopiedItemId(null), 1500)
    }
  }, [copySelected])

  // 関数の最新参照を保持するref
  const handlersRef = useRef({
    handleNumber,
    selectPrevious,
    selectNext,
    pasteSelected,
    copySelected: handleCopySelected,
    handleSearch,
    focusSearch: handleSearch,
    focusCards,
    focusPinFilter,
    focusAppFilter,
    focusSecretMode,
    getFocusArea,
    getIsSecretMode: () => isSecretMode,
    nextAppIcon,
    prevAppIcon,
    closePanel,
    clearAppFilter,
    hasAppFilter,
    hasPinFilter,
    toggleShowPinnedOnly,
    togglePinSelected,
    openUrlSelected,
    enterSecretMode: handleEnterSecretMode,
    exitSecretMode: handleExitSecretMode,
    toggleSecretSelected,
  })

  // 最新の関数参照を更新
  useEffect(() => {
    handlersRef.current = {
      handleNumber,
      selectPrevious,
      selectNext,
      pasteSelected,
      copySelected: handleCopySelected,
      handleSearch,
      focusSearch: handleSearch,
      focusCards,
      focusPinFilter,
      focusAppFilter,
      focusSecretMode,
      getFocusArea,
      getIsSecretMode: () => isSecretMode,
      nextAppIcon,
      prevAppIcon,
      closePanel,
      clearAppFilter,
      hasAppFilter,
      hasPinFilter,
      toggleShowPinnedOnly,
      togglePinSelected,
      openUrlSelected,
      enterSecretMode: handleEnterSecretMode,
      exitSecretMode: handleExitSecretMode,
      toggleSecretSelected,
    }
  })

  // グローバルショートカットからのIPCイベントをリッスン（一度だけ登録）
  const listenersRegistered = useRef(false)

  useEffect(() => {
    // 既に登録済みならスキップ
    if (listenersRegistered.current) {
      return
    }

    listenersRegistered.current = true

    const handleShortcutNumber = (_event: any, num: number) => {
      handlersRef.current.handleNumber(num)
    }

    const handleShortcutNavigate = (
      _event: any,
      direction: 'left' | 'right' | 'up' | 'down'
    ) => {
      const currentFocusArea = handlersRef.current.getFocusArea()

      switch (direction) {
        case 'left':
          if (currentFocusArea === 'appFilter') {
            // アプリフィルターで左 -> 前のアプリ or ピンフィルターへ
            const hasPrevApp = handlersRef.current.prevAppIcon()
            if (!hasPrevApp) {
              handlersRef.current.clearAppFilter()
              handlersRef.current.focusPinFilter()
            }
          } else if (currentFocusArea === 'pinFilter') {
            // ピンフィルターで左 -> フィルター解除して検索欄
            if (handlersRef.current.hasPinFilter()) {
              handlersRef.current.toggleShowPinnedOnly()
            }
            handlersRef.current.focusSearch()
          } else if (currentFocusArea === 'cards') {
            handlersRef.current.selectPrevious()
          }
          break
        case 'right':
          if (currentFocusArea === 'search') {
            // 検索欄で右 -> ピンフィルター
            handlersRef.current.focusPinFilter()
          } else if (currentFocusArea === 'pinFilter') {
            // ピンフィルターで右 -> フィルター解除してアプリフィルター
            if (handlersRef.current.hasPinFilter()) {
              handlersRef.current.toggleShowPinnedOnly()
            }
            handlersRef.current.focusAppFilter()
          } else if (currentFocusArea === 'appFilter') {
            // アプリフィルターで右 -> 次のアプリ
            handlersRef.current.nextAppIcon()
          } else if (currentFocusArea === 'cards') {
            handlersRef.current.selectNext()
          }
          break
        case 'up':
          if (currentFocusArea === 'secretMode') {
            // シークレットモードで上 -> 検索バーにフォーカス（exitしない）
            handlersRef.current.focusSearch()
          } else if (currentFocusArea === 'search') {
            // 検索バーで上
            if (handlersRef.current.getIsSecretMode()) {
              // シークレットモード中 -> 通常モードに戻る
              handlersRef.current.exitSecretMode()
            }
            // 通常モードの検索バーでは何もしない
          } else if (currentFocusArea === 'cards') {
            // カード一覧で上 -> フィルタ状態によって遷移先を決定
            if (handlersRef.current.hasAppFilter()) {
              handlersRef.current.focusAppFilter()
            } else if (handlersRef.current.hasPinFilter()) {
              handlersRef.current.focusPinFilter()
            } else {
              handlersRef.current.focusSearch()
            }
          }
          break
        case 'down':
          if (currentFocusArea === 'cards') {
            // カード一覧で下 -> シークレットモードへ
            handlersRef.current.enterSecretMode()
          } else if (
            currentFocusArea === 'search' ||
            currentFocusArea === 'pinFilter' ||
            currentFocusArea === 'appFilter'
          ) {
            // 検索欄/ピンフィルター/アプリフィルターで下
            if (handlersRef.current.getIsSecretMode()) {
              // シークレットモード中 -> シークレットカードに戻る
              handlersRef.current.focusSecretMode()
            } else {
              // 通常モード -> カード一覧にフォーカス（フィルタは維持）
              handlersRef.current.focusCards()
            }
          }
          break
      }
    }

    const handleShortcutEnter = () => {
      const currentFocusArea = handlersRef.current.getFocusArea()
      // 検索欄にフォーカスがある時は Enter でペーストしない
      if (currentFocusArea === 'search') {
        return
      }
      // ピンフィルターにフォーカスがある時は Enter でカード一覧に移動
      if (currentFocusArea === 'pinFilter') {
        handlersRef.current.focusCards()
        return
      }
      // シークレットモードでもペースト可能
      handlersRef.current.pasteSelected()
    }

    const handleShortcutSearch = () => {
      handlersRef.current.handleSearch()
    }

    const handleShortcutEscape = () => {
      const currentFocusArea = handlersRef.current.getFocusArea()
      if (currentFocusArea === 'secretMode') {
        // シークレットモードでは通常モードに戻る
        handlersRef.current.exitSecretMode()
      } else if (currentFocusArea === 'cards') {
        // カードにフォーカスがある時はパネルを閉じる
        handlersRef.current.closePanel()
      } else if (currentFocusArea === 'appFilter') {
        // アプリフィルターにフォーカスがある時はフィルタ解除してカードに戻す
        handlersRef.current.clearAppFilter()
        handlersRef.current.focusCards()
      } else if (currentFocusArea === 'pinFilter') {
        // ピンフィルターにフォーカスがある時はカードに戻す
        handlersRef.current.focusCards()
      } else {
        // 検索欄にフォーカスがある時はカードに戻す
        handlersRef.current.focusCards()
      }
    }

    // sキーでシークレット
    const handleShortcutSecret = () => {
      const currentFocusArea = handlersRef.current.getFocusArea()
      if (currentFocusArea === 'cards' || currentFocusArea === 'secretMode') {
        handlersRef.current.toggleSecretSelected()
      }
    }

    // Spaceキーでコピー
    const handleShortcutCopy = () => {
      const currentFocusArea = handlersRef.current.getFocusArea()
      if (currentFocusArea === 'cards' || currentFocusArea === 'secretMode') {
        handlersRef.current.copySelected()
      }
    }

    // パネル表示時にフォーカスをカードに初期化
    const handlePanelShown = () => {
      handlersRef.current.focusCards()
    }

    // uIOhookからのCmdキー状態変更を受信
    const handleCmdStateChanged = (_event: any, isCmdPressed: boolean) => {
      setIsCmdPressed(isCmdPressed)
    }

    // ウィンドウ内でのCmd+F/Ctrl+Fをキャッチ、Cmdキー状態も追跡
    const handleKeyDown = (e: KeyboardEvent) => {
      // すべてのkeydownイベントでCmd/Ctrlキーの状態をチェック
      const cmdState = e.metaKey || e.ctrlKey
      setIsCmdPressed(cmdState)

      if ((e.metaKey || e.ctrlKey) && e.key === 'f') {
        e.preventDefault()
        handlersRef.current.handleSearch()
      }
    }

    // Cmdキーの解放を検知
    const handleKeyUp = (e: KeyboardEvent) => {
      // すべてのkeyupイベントでCmd/Ctrlキーの状態をチェック
      const cmdState = e.metaKey || e.ctrlKey
      setIsCmdPressed(cmdState)
    }

    // ウィンドウがフォーカスを失った時にCmdキー状態をリセット
    const handleBlur = () => {
      setIsCmdPressed(false)
    }

    // pキーでピン留め（グローバルショートカットからのIPC）
    const handleShortcutPin = () => {
      if (handlersRef.current.getFocusArea() === 'cards') {
        handlersRef.current.togglePinSelected()
      }
    }

    // Cmd+EnterでURLをブラウザで開く
    const handleShortcutOpenUrl = () => {
      handlersRef.current.openUrlSelected()
    }

    window.addEventListener('keydown', handleKeyDown)
    window.addEventListener('keyup', handleKeyUp)
    window.addEventListener('blur', handleBlur)
    window.ipcRenderer.on('panel:shown', handlePanelShown)
    window.ipcRenderer.on('cmd-state-changed', handleCmdStateChanged)
    window.ipcRenderer.on('shortcut:number', handleShortcutNumber)
    window.ipcRenderer.on('shortcut:navigate', handleShortcutNavigate)
    window.ipcRenderer.on('shortcut:enter', handleShortcutEnter)
    window.ipcRenderer.on('shortcut:search', handleShortcutSearch)
    window.ipcRenderer.on('shortcut:escape', handleShortcutEscape)
    window.ipcRenderer.on('shortcut:pin', handleShortcutPin)
    window.ipcRenderer.on('shortcut:open-url', handleShortcutOpenUrl)
    window.ipcRenderer.on('shortcut:secret', handleShortcutSecret)
    window.ipcRenderer.on('shortcut:copy', handleShortcutCopy)

    return () => {
      window.removeEventListener('keydown', handleKeyDown)
      window.removeEventListener('keyup', handleKeyUp)
      window.removeEventListener('blur', handleBlur)
      window.ipcRenderer.off('panel:shown', handlePanelShown)
      window.ipcRenderer.off('cmd-state-changed', handleCmdStateChanged)
      window.ipcRenderer.off('shortcut:number', handleShortcutNumber)
      window.ipcRenderer.off('shortcut:navigate', handleShortcutNavigate)
      window.ipcRenderer.off('shortcut:enter', handleShortcutEnter)
      window.ipcRenderer.off('shortcut:search', handleShortcutSearch)
      window.ipcRenderer.off('shortcut:escape', handleShortcutEscape)
      window.ipcRenderer.off('shortcut:pin', handleShortcutPin)
      window.ipcRenderer.off('shortcut:open-url', handleShortcutOpenUrl)
      window.ipcRenderer.off('shortcut:secret', handleShortcutSecret)
      window.ipcRenderer.off('shortcut:copy', handleShortcutCopy)
      listenersRegistered.current = false
    }
  }, []) // 空の依存配列で一度だけ実行

  return (
    <div
      className={cn(
        'h-full flex flex-col smooth-corners-system p-2',
        'bg-transparent', // Liquid Glass効果を見せるため透明に
        'rounded-xl',
        'transition-all duration-300 ease-out',
        theme === 'dark' ? 'dark' : '',
      )}
    >
      {/* ヘッダー */}
      <div
        className={cn(
          'flex-shrink-0 p-1 flex items-center gap-2 rounded-lg transition-all duration-300',
          isSecretMode && 'bg-purple-500/10'
        )}
      >
        {/* シークレットモードバッジ */}
        <div
          className={cn(
            'flex items-center gap-1.5 px-2 py-1 rounded-md bg-purple-600/90 text-white text-xs font-medium',
            'transition-all duration-300 ease-out origin-left',
            isSecretMode
              ? 'opacity-100 scale-100 translate-x-0'
              : 'opacity-0 scale-90 -translate-x-2 pointer-events-none w-0 px-0 overflow-hidden'
          )}
        >
          <Lock className="w-3 h-3 flex-shrink-0" />
          <span className="whitespace-nowrap">Secret Mode</span>
        </div>
        <div className="flex-1">
          <SearchBar
            ref={searchBarRef}
            value={searchQuery}
            onChange={setSearchQuery}
            placeholder="Search clipboard history..."
            showPinnedOnly={showPinnedOnly}
            onTogglePinnedOnly={toggleShowPinnedOnly}
            pinFilterHasFocus={focusArea === 'pinFilter'}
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
      <div className="flex-1 min-h-0 relative overflow-hidden -mx-4">
        {isLoading ? (
          <div className="flex items-center justify-center h-full">
            <Loader2 className="w-6 h-6 animate-spin text-muted-foreground" />
          </div>
        ) : (
          <>
            {/* 通常モード */}
            <div
              className={cn(
                'absolute inset-0 transition-all duration-300 ease-out',
                isSecretMode
                  ? 'opacity-0 -translate-y-3 pointer-events-none'
                  : 'opacity-100 translate-y-0'
              )}
            >
              <CardList
                items={filteredItems}
                selectedIndex={selectedIndex}
                onSelect={setSelectedIndex}
                onPaste={paste}
                onTogglePin={togglePin}
                onToggleSecret={toggleSecret}
                onDelete={deleteItem}
                hasFocus={focusArea === 'cards'}
                isCmdPressed={isCmdPressed}
                copiedItemId={copiedItemId}
              />
            </div>
            {/* シークレットモード */}
            <div
              className={cn(
                'absolute inset-0 transition-all duration-300 ease-out',
                isSecretMode
                  ? 'opacity-100 translate-y-0'
                  : 'opacity-0 translate-y-3 pointer-events-none'
              )}
            >
              <CardList
                items={filteredSecretItems}
                selectedIndex={selectedIndex}
                onSelect={setSelectedIndex}
                onPaste={paste}
                onTogglePin={togglePin}
                onToggleSecret={toggleSecret}
                onDelete={deleteItem}
                hasFocus={focusArea === 'secretMode'}
                isCmdPressed={isCmdPressed}
                copiedItemId={copiedItemId}
              />
            </div>
          </>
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
