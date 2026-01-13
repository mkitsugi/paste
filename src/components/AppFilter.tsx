import { useMemo, useState, forwardRef, useImperativeHandle, useRef, useEffect } from 'react'
import { useAppIcon } from '@/hooks/useAppIcon'
import { useDominantColor } from '@/hooks/useDominantColor'
import { cn } from '@/lib/utils'
import type { ClipboardItem } from '@/types/clipboard'

interface AppFilterProps {
  items: ClipboardItem[]
  selectedApp: string | null
  onSelectApp: (app: string | null) => void
  hasFocus?: boolean
}

export interface AppFilterRef {
  focus: () => void
  next: () => boolean
  prev: () => boolean
  getSelectedIndex: () => number
}

// 個別のアプリアイコンコンポーネント
const AppIconButton = forwardRef<HTMLButtonElement, {
  appName: string
  isSelected: boolean
  isFocused: boolean
  onClick: () => void
}>(function AppIconButton({ appName, isSelected, isFocused, onClick }, ref) {
  const icon = useAppIcon(appName)
  const dominantColor = useDominantColor(icon, appName)

  // フォーカス/選択時のスタイル
  const ringStyle = (isFocused || isSelected) && dominantColor
    ? {
        boxShadow: `0 0 0 2px ${dominantColor.text}`,
      }
    : undefined

  return (
    <button
      ref={ref}
      onClick={onClick}
      className={cn(
        'flex-shrink-0 w-7 h-7 rounded-lg overflow-hidden transition-all',
        'hover:scale-110 hover:ring-2 hover:ring-primary/50',
        (isSelected || isFocused) && 'scale-110',
        (isSelected || isFocused) && !dominantColor && 'ring-2 ring-primary'
      )}
      style={ringStyle}
      title={appName}
    >
      {icon ? (
        <img
          src={icon}
          alt={appName}
          className="w-full h-full object-contain"
        />
      ) : (
        <div className="w-full h-full bg-muted flex items-center justify-center text-[10px] text-muted-foreground">
          {appName.charAt(0).toUpperCase()}
        </div>
      )}
    </button>
  )
})

export const AppFilter = forwardRef<AppFilterRef, AppFilterProps>(function AppFilter(
  { items, selectedApp, onSelectApp, hasFocus = false },
  ref
) {
  const [focusedIndex, setFocusedIndex] = useState(-1)
  const buttonRefs = useRef<(HTMLButtonElement | null)[]>([])
  const prevFocusedIndexRef = useRef(-1)

  // ユニークなアプリ名を抽出（出現頻度順にソート）
  const apps = useMemo(() => {
    const appCounts = new Map<string, number>()

    for (const item of items) {
      if (item.copiedFromApp) {
        appCounts.set(
          item.copiedFromApp,
          (appCounts.get(item.copiedFromApp) || 0) + 1
        )
      }
    }

    // 頻度順にソートして上位5つだけ
    return Array.from(appCounts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5)
      .map(([name]) => name)
  }, [items])

  useImperativeHandle(ref, () => ({
    focus: () => {
      if (apps.length > 0) {
        // 選択中のアプリがあればそのインデックスにフォーカス
        const selectedIndex = selectedApp ? apps.indexOf(selectedApp) : -1
        setFocusedIndex(selectedIndex >= 0 ? selectedIndex : 0)
      }
    },
    next: () => {
      if (focusedIndex < apps.length - 1) {
        setFocusedIndex(focusedIndex + 1)
        return true
      }
      return false
    },
    prev: () => {
      if (focusedIndex > 0) {
        setFocusedIndex(focusedIndex - 1)
        return true
      }
      setFocusedIndex(-1)
      return false
    },
    getSelectedIndex: () => focusedIndex,
  }), [apps, selectedApp, focusedIndex])

  // フォーカスがリセットされたらリセット
  useEffect(() => {
    if (focusedIndex === -1) return
    // アプリ数が変わったらリセット
    if (focusedIndex >= apps.length) {
      setFocusedIndex(apps.length > 0 ? 0 : -1)
    }
  }, [apps.length, focusedIndex])

  // フォーカスが外れたらリセット
  useEffect(() => {
    if (!hasFocus) {
      setFocusedIndex(-1)
    }
  }, [hasFocus])

  // フォーカスが当たったアプリでフィルタをかける
  useEffect(() => {
    if (focusedIndex !== prevFocusedIndexRef.current) {
      prevFocusedIndexRef.current = focusedIndex
      if (focusedIndex >= 0 && focusedIndex < apps.length) {
        onSelectApp(apps[focusedIndex])
      }
    }
  }, [focusedIndex, apps, onSelectApp])

  if (apps.length === 0) {
    return null
  }

  return (
    <div className="flex items-center gap-1.5">
      {apps.map((appName, index) => (
        <AppIconButton
          key={appName}
          ref={(el) => { buttonRefs.current[index] = el }}
          appName={appName}
          isSelected={selectedApp === appName}
          isFocused={hasFocus && focusedIndex === index}
          onClick={() => {
            // 同じアプリをクリックしたら解除
            if (selectedApp === appName) {
              onSelectApp(null)
            } else {
              onSelectApp(appName)
            }
          }}
        />
      ))}
    </div>
  )
})
