import { useState, useEffect } from 'react'

// カラーキャッシュ（アプリ名でキャッシュ）
const colorCache = new Map<string, { bg: string; text: string }>()

/**
 * ImageDataからドミナントカラー（最も使われている色）を抽出
 */
function getDominantColor(imageData: ImageData): [number, number, number] {
  const data = imageData.data
  const colorCounts: Record<
    string,
    { count: number; r: number; g: number; b: number }
  > = {}

  for (let i = 0; i < data.length; i += 4) {
    const r = data[i]
    const g = data[i + 1]
    const b = data[i + 2]
    const a = data[i + 3]

    // 透明なピクセルはスキップ
    if (a < 128) continue

    // 白や黒に近い色はスキップ（背景色として使いにくい）
    const brightness = (r + g + b) / 3
    if (brightness > 240 || brightness < 15) continue

    // グレーに近い色もスキップ（彩度が低い）
    const max = Math.max(r, g, b)
    const min = Math.min(r, g, b)
    const saturation = max === 0 ? 0 : (max - min) / max
    if (saturation < 0.15) continue

    // 色を16単位で量子化してグループ化
    const key = `${Math.floor(r / 16)}-${Math.floor(g / 16)}-${Math.floor(b / 16)}`

    if (!colorCounts[key]) {
      colorCounts[key] = { count: 0, r: 0, g: 0, b: 0 }
    }
    colorCounts[key].count++
    colorCounts[key].r += r
    colorCounts[key].g += g
    colorCounts[key].b += b
  }

  // 最も多い色を見つける
  let maxKey = ''
  let maxCount = 0
  for (const [key, value] of Object.entries(colorCounts)) {
    if (value.count > maxCount) {
      maxCount = value.count
      maxKey = key
    }
  }

  // 見つからなかった場合はグレー
  if (!maxKey) return [128, 128, 128]

  const best = colorCounts[maxKey]
  return [
    Math.round(best.r / best.count),
    Math.round(best.g / best.count),
    Math.round(best.b / best.count),
  ]
}

export function useDominantColor(
  imageBase64: string | null,
  cacheKey?: string
): { bg: string; text: string } | null {
  const [color, setColor] = useState<{ bg: string; text: string } | null>(
    () => {
      if (cacheKey && colorCache.has(cacheKey)) {
        return colorCache.get(cacheKey)!
      }
      return null
    }
  )

  useEffect(() => {
    if (!imageBase64) {
      setColor(null)
      return
    }

    // キャッシュ確認
    if (cacheKey && colorCache.has(cacheKey)) {
      setColor(colorCache.get(cacheKey)!)
      return
    }

    const img = new Image()
    img.onload = () => {
      const canvas = document.createElement('canvas')
      const ctx = canvas.getContext('2d')
      if (!ctx) return

      // 小さいサイズにリサイズして処理を高速化
      const size = 32
      canvas.width = size
      canvas.height = size
      ctx.drawImage(img, 0, 0, size, size)

      const imageData = ctx.getImageData(0, 0, size, size)
      const [r, g, b] = getDominantColor(imageData)

      const result = {
        bg: `rgba(${r}, ${g}, ${b}, 0.8)`,
        text: `rgb(${r}, ${g}, ${b})`,
      }

      if (cacheKey) {
        colorCache.set(cacheKey, result)
      }
      setColor(result)
    }

    img.src = imageBase64
  }, [imageBase64, cacheKey])

  return color
}
