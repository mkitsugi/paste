import { useEffect, useCallback } from 'react';

interface UseKeyboardNavOptions {
  onEnter: () => void;
  onEscape: () => void;
  onArrowLeft: () => void;
  onArrowRight: () => void;
  onNumber: (num: number) => void;
  onSearch?: () => void;
  disabled?: boolean;
}

export function useKeyboardNav(options: UseKeyboardNavOptions) {
  const { onEnter, onEscape, onArrowLeft, onArrowRight, onNumber, onSearch, disabled } = options;

  const handleKeyDown = useCallback(
    (e: KeyboardEvent) => {
      if (disabled) return;

      // 入力フィールドにフォーカスがある場合は矢印キーのみ処理
      const isInputFocused =
        document.activeElement?.tagName === 'INPUT' ||
        document.activeElement?.tagName === 'TEXTAREA';

      // Cmd+F (Mac) / Ctrl+F (Windows) で検索フォーカス
      if ((e.metaKey || e.ctrlKey) && e.key === 'f') {
        e.preventDefault();
        onSearch?.();
        return;
      }

      switch (e.key) {
        case 'Enter':
          if (!isInputFocused) {
            e.preventDefault();
            onEnter();
          }
          break;

        case 'Escape':
          e.preventDefault();
          onEscape();
          break;

        case 'ArrowLeft':
          e.preventDefault();
          onArrowLeft();
          break;

        case 'ArrowRight':
          e.preventDefault();
          onArrowRight();
          break;

        case '1':
        case '2':
        case '3':
        case '4':
        case '5':
        case '6':
        case '7':
        case '8':
        case '9':
          if (!isInputFocused) {
            e.preventDefault();
            onNumber(parseInt(e.key, 10));
          }
          break;
      }
    },
    [onEnter, onEscape, onArrowLeft, onArrowRight, onNumber, onSearch, disabled]
  );

  useEffect(() => {
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [handleKeyDown]);
}
