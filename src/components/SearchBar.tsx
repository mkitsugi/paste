import { useRef, useEffect, forwardRef, useImperativeHandle } from 'react'
import { useTranslation } from 'react-i18next'
import { Search, X, Pin } from 'lucide-react'
import { Input } from '@/components/ui/input'
import { cn } from '@/lib/utils'

interface SearchBarProps {
  value: string
  onChange: (value: string) => void
  placeholder?: string
  autoFocus?: boolean
  className?: string
  showPinnedOnly?: boolean
  onTogglePinnedOnly?: () => void
  pinFilterHasFocus?: boolean
}

export interface SearchBarRef {
  focus: () => void
  blur: () => void
}

export const SearchBar = forwardRef<SearchBarRef, SearchBarProps>(
  function SearchBar(
    {
      value,
      onChange,
      placeholder,
      autoFocus = false,
      className,
      showPinnedOnly = false,
      onTogglePinnedOnly,
      pinFilterHasFocus = false,
    },
    ref
  ) {
    const { t } = useTranslation('panel')
    const inputRef = useRef<HTMLInputElement>(null)
    const resolvedPlaceholder = placeholder ?? t('search.placeholder')

    useImperativeHandle(ref, () => ({
      focus: () => inputRef.current?.focus(),
      blur: () => inputRef.current?.blur(),
    }))

    useEffect(() => {
      if (autoFocus && inputRef.current) {
        inputRef.current.focus()
      }
    }, [autoFocus])

    const handleClear = () => {
      onChange('')
      inputRef.current?.focus()
    }

    return (
      <div className={cn('flex items-center gap-2', className)}>
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
          <Input
            ref={inputRef}
            type="text"
            value={value}
            onChange={(e) => onChange(e.target.value)}
            placeholder={resolvedPlaceholder}
            className="pl-9 pr-9 bg-muted/50 border-border/50 focus:border-primary rounded-xl smooth-corners"
          />
          {value && (
            <button
              onClick={handleClear}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
        {onTogglePinnedOnly && (
          <button
            onClick={onTogglePinnedOnly}
            className={cn(
              'p-2 rounded-xl transition-colors flex-shrink-0',
              showPinnedOnly
                ? 'bg-rose-400 text-white'
                : 'bg-muted/75 text-rose-400 hover:text-foreground hover:bg-muted',
              pinFilterHasFocus && 'ring-2 ring-rose-600/50'
            )}
            title={showPinnedOnly ? t('search.showAll') : t('search.showPinnedOnly')}
          >
            <Pin
              className={cn(
                'w-4 h-4 duration-200 transition-transform',
                showPinnedOnly && 'rotate-45 '
              )}
            />
          </button>
        )}
      </div>
    )
  }
)
