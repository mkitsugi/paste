import { useState, useEffect } from 'react'

// 画像キャッシュ（コンポーネント間で共有）
const imageCache = new Map<string, string | null>()

export function useImageBase64(imagePath?: string): string | null {
  const [imageData, setImageData] = useState<string | null>(() => {
    if (!imagePath) return null
    return imageCache.get(imagePath) ?? null
  })

  useEffect(() => {
    if (!imagePath) {
      setImageData(null)
      return
    }

    // キャッシュにあればそれを使う
    if (imageCache.has(imagePath)) {
      const cached = imageCache.get(imagePath) ?? null
      setImageData(cached)
      return
    }

    // IPC で画像を取得
    let cancelled = false
    console.log('[useImageBase64] Fetching:', imagePath)

    window.ipcRenderer
      .invoke('image:get-base64', { imagePath })
      .then((result: string | null) => {
        console.log('[useImageBase64] Got:', result ? 'data' : 'null')
        imageCache.set(imagePath, result)
        if (!cancelled) {
          console.log('[useImageBase64] Setting image data')
          setImageData(result)
        }
      })
      .catch((err) => {
        console.error('[useImageBase64] Error:', err)
        imageCache.set(imagePath, null)
        if (!cancelled) {
          setImageData(null)
        }
      })

    return () => {
      cancelled = true
    }
  }, [imagePath])

  return imageData
}
