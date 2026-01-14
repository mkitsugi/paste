import { useRef, useEffect } from 'react'
import { useTranslation } from 'react-i18next'
import { useVirtualizer } from '@tanstack/react-virtual'
import { ClipboardCard } from './ClipboardCard'
import type { ClipboardItem } from '@/types/clipboard'

interface CardListProps {
  items: ClipboardItem[]
  selectedIndex: number
  onSelect: (index: number) => void
  onPaste: (id: string) => void
  onTogglePin: (id: string) => void
  onToggleSecret?: (id: string) => void
  onDelete: (id: string) => void
  hasFocus?: boolean
  isCmdPressed?: boolean
  copiedItemId?: string | null
}

// カードの幅（w-58 = 232px）+ gap（16px）
const CARD_WIDTH = 232
const GAP = 16
const PADDING_LEFT = 24 // 左のパディング
const PADDING_RIGHT = 8 // 右のパディング

export function CardList({
  items,
  selectedIndex,
  onSelect,
  onPaste,
  onTogglePin,
  onToggleSecret,
  onDelete,
  hasFocus = true,
  isCmdPressed = false,
  copiedItemId = null,
}: CardListProps) {
  const { t } = useTranslation('panel')
  const scrollRef = useRef<HTMLDivElement>(null)

  const virtualizer = useVirtualizer({
    count: items.length,
    getScrollElement: () => scrollRef.current,
    estimateSize: () => CARD_WIDTH + GAP,
    horizontal: true,
    overscan: 3, // 画面外に3枚分余分にレンダリング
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

  if (items.length === 0) {
    return (
      <div className="flex items-center justify-center h-full text-muted-foreground">
        <p>{t('empty.noHistory')}</p>
      </div>
    )
  }

  return (
    <div
      className="h-full overflow-x-auto overflow-y-hidden scrollbar-hide"
      ref={scrollRef}
    >
      <div
        className="relative h-full py-4"
        style={{
          width: `${virtualizer.getTotalSize() + PADDING_LEFT + PADDING_RIGHT}px`,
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
                left: `${virtualItem.start + PADDING_LEFT}px`,
                width: `${CARD_WIDTH}px`,
              }}
            >
              <ClipboardCard
                item={item}
                isSelected={virtualItem.index === selectedIndex}
                showSelectionRing={
                  hasFocus && virtualItem.index === selectedIndex
                }
                onSelect={() => onSelect(virtualItem.index)}
                onPaste={() => onPaste(item.id)}
                onTogglePin={() => onTogglePin(item.id)}
                onToggleSecret={
                  onToggleSecret ? () => onToggleSecret(item.id) : undefined
                }
                onDelete={() => onDelete(item.id)}
                isCmdPressed={isCmdPressed}
                isCopied={copiedItemId === item.id}
              />
            </div>
          )
        })}
      </div>
    </div>
  )
}
