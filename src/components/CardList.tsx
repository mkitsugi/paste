import { useRef, useEffect } from 'react'
import { ClipboardCard } from './ClipboardCard'
import type { ClipboardItem } from '@/types/clipboard'

interface CardListProps {
  items: ClipboardItem[]
  selectedIndex: number
  onSelect: (index: number) => void
  onPaste: (id: string) => void
  onTogglePin: (id: string) => void
  onDelete: (id: string) => void
  hasFocus?: boolean
}

export function CardList({
  items,
  selectedIndex,
  onSelect,
  onPaste,
  onTogglePin,
  onDelete,
  hasFocus = true,
}: CardListProps) {
  const scrollRef = useRef<HTMLDivElement>(null)
  const cardRefs = useRef<Map<number, HTMLDivElement>>(new Map())

  // 選択が変わったら自動スクロール
  useEffect(() => {
    const card = cardRefs.current.get(selectedIndex)
    if (card && scrollRef.current) {
      card.scrollIntoView({
        behavior: 'smooth',
        block: 'nearest',
        inline: 'center',
      })
    }
  }, [selectedIndex])

  if (items.length === 0) {
    return (
      <div className="flex items-center justify-center h-full text-muted-foreground">
        <p>No clipboard history</p>
      </div>
    )
  }

  return (
    <div
      className="h-full overflow-x-auto overflow-y-hidden scrollbar-hide -mx-2 w-[calc(100%+16px)]"
      ref={scrollRef}
    >
      <div className="flex gap-4 py-4 h-full">
        <div className="w-2 flex-shrink-0" /> {/* 左スペーサー */}
        {items.map((item, index) => (
          <div
            key={item.id}
            className="h-full flex-shrink-0"
            ref={(el) => {
              if (el) {
                cardRefs.current.set(index, el)
              } else {
                cardRefs.current.delete(index)
              }
            }}
          >
            <ClipboardCard
              item={item}
              isSelected={index === selectedIndex}
              showSelectionRing={hasFocus && index === selectedIndex}
              onSelect={() => onSelect(index)}
              onPaste={() => onPaste(item.id)}
              onTogglePin={() => onTogglePin(item.id)}
              onDelete={() => onDelete(item.id)}
            />
          </div>
        ))}
        <div className="w-6 flex-shrink-0" /> {/* 右スペーサー */}
      </div>
    </div>
  )
}
