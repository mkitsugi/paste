import { useRef, useEffect } from 'react'
import { useTranslation } from 'react-i18next'
import { useVirtualizer } from '@tanstack/react-virtual'
import { Lock } from 'lucide-react'
import { ClipboardCard } from './ClipboardCard'
import type { ClipboardItem } from '@/types/clipboard'

interface SecretModePanelProps {
  items: ClipboardItem[]
  selectedIndex: number
  onSelect: (index: number) => void
  onPaste: (id: string) => void
  onTogglePin: (id: string) => void
  onToggleSecret: (id: string) => void
  onDelete: (id: string) => void
  hasFocus?: boolean
}

// カードの幅（w-58 = 232px）+ gap（16px）
const CARD_WIDTH = 232
const GAP = 16
const PADDING = 8 // 左右のパディング

export function SecretModePanel({
  items,
  selectedIndex,
  onSelect,
  onPaste,
  onTogglePin,
  onToggleSecret,
  onDelete,
  hasFocus = true,
}: SecretModePanelProps) {
  const { t } = useTranslation('secret')
  const scrollRef = useRef<HTMLDivElement>(null)

  const virtualizer = useVirtualizer({
    count: items.length,
    getScrollElement: () => scrollRef.current,
    estimateSize: () => CARD_WIDTH + GAP,
    horizontal: true,
    overscan: 3,
  })

  // 選択が変わったら自動スクロール
  useEffect(() => {
    if (items.length > 0) {
      virtualizer.scrollToIndex(selectedIndex, {
        align: 'center',
        behavior: 'smooth',
      })
    }
  }, [selectedIndex, virtualizer, items.length])

  return (
    <div className="h-full flex flex-col">
      {/* シークレットモードヘッダー */}
      <div className="flex-shrink-0 px-4 py-2 bg-gradient-to-r from-purple-900/50 to-indigo-900/50 border-b border-purple-500/30 rounded-t-xl">
        <div className="flex items-center gap-2">
          <div className="p-1.5 rounded-full bg-purple-500/20 animate-pulse">
            <Lock className="w-4 h-4 text-purple-300" />
          </div>
          <span className="text-sm font-medium text-purple-200">
            {t('header.title')}
          </span>
          <span className="text-xs text-purple-400 ml-auto">
            {t('header.itemCount', { count: items.length })} • {t('header.exitHint')}
          </span>
        </div>
      </div>

      {/* シークレットカードリスト（ダークテーマスタイル） */}
      <div className="flex-1 min-h-0 bg-gray-950/30 rounded-b-xl">
        {items.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-full text-purple-400">
            <Lock className="w-12 h-12 mb-2 opacity-50" />
            <p>{t('empty.title')}</p>
            <p className="text-xs text-purple-500 mt-1">
              {t('empty.hint')}
            </p>
          </div>
        ) : (
          <div
            className="h-full overflow-x-auto overflow-y-hidden scrollbar-hide"
            ref={scrollRef}
          >
            <div
              className="relative h-full py-4"
              style={{
                width: `${virtualizer.getTotalSize() + PADDING * 2}px`,
              }}
            >
              {virtualizer.getVirtualItems().map((virtualItem) => {
                const item = items[virtualItem.index]
                if (!item) return null

                return (
                  <div
                    key={item.id}
                    className="absolute top-4 bottom-4"
                    style={{
                      left: `${virtualItem.start + PADDING}px`,
                      width: `${CARD_WIDTH}px`,
                    }}
                  >
                    <ClipboardCard
                      item={item}
                      isSelected={virtualItem.index === selectedIndex}
                      showSelectionRing={hasFocus && virtualItem.index === selectedIndex}
                      onSelect={() => onSelect(virtualItem.index)}
                      onPaste={() => onPaste(item.id)}
                      onTogglePin={() => onTogglePin(item.id)}
                      onToggleSecret={() => onToggleSecret(item.id)}
                      onDelete={() => onDelete(item.id)}
                      isSecretMode={true}
                    />
                  </div>
                )
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
